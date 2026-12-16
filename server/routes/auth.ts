import crypto from 'crypto';
import { Router } from 'express';
import {
  connectToDatabase,
  getDbStatus,
  isDbConnected,
  PasswordResetCodeModel,
  UserModel,
} from '../db.ts';
import { isEmailConfigured, sendPasswordResetCodeEmail } from '../email.ts';
import {
  AppError,
  checkLoginRateLimit,
  clearAuthCookie,
  clearFailedLoginAttempts,
  ensureDbReady,
  extractTokenFromRequest,
  formatAuthenticatedUser,
  getClientAttemptKey,
  hashPassword,
  hashResetCode,
  recordFailedLoginAttempt,
  requireAuth,
  signAuthToken,
  validatePasswordStrength,
  verifyPassword,
  verifyResetCodeHash,
  verifyTokenAndLoadUser,
  type AuthenticatedRequest,
} from '../security.ts';
import { requireNonEmptyString, requireValidEmail } from '../validation.ts';

const router = Router();

router.get('/status', async (req, res, next) => {
  try {
    let status = getDbStatus();
    if (status.configured && !status.connected) {
      await connectToDatabase();
      status = getDbStatus();
    }

    if (!isDbConnected()) {
      res.json({
        needsSetup: false,
        authenticated: false,
        user: null,
        dbConfigured: status.configured,
        dbConnected: false,
        dbError: status.error,
      });
      return;
    }

    const userCount = await UserModel.countDocuments();
    const needsSetup = userCount === 0;

    if (needsSetup) {
      res.json({
        needsSetup: true,
        authenticated: false,
        user: null,
        dbConfigured: true,
        dbConnected: true,
        dbError: null,
      });
      return;
    }

    clearAuthCookie(res);
    const token = extractTokenFromRequest(req);
    const user = token ? await verifyTokenAndLoadUser(token) : null;

    res.json({
      needsSetup: false,
      authenticated: Boolean(user),
      user,
      dbConfigured: true,
      dbConnected: true,
      dbError: null,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/setup', async (req, res, next) => {
  try {
    await ensureDbReady();

    const userCount = await UserModel.countDocuments();
    if (userCount > 0) {
      throw new AppError(
        'Administrator account already exists. Public registration is disabled.',
        403,
        'SETUP_ALREADY_COMPLETED'
      );
    }

    const username = requireNonEmptyString(req.body?.username, 'Username', 50);
    if (!/^[a-zA-Z0-9_.-]{3,50}$/.test(username)) {
      throw new AppError(
        'Username must be 3 to 50 characters using letters, numbers, dots, underscores, or hyphens.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const email = requireValidEmail(req.body?.email, 'Gmail');
    const fullName = requireNonEmptyString(req.body?.fullName || 'Administrator', 'Full Name', 100);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    const strengthError = validatePasswordStrength(password);
    if (strengthError) {
      throw new AppError(strengthError, 400, 'WEAK_PASSWORD');
    }

    if (password !== confirmPassword) {
      throw new AppError('Password confirmation does not match.', 400, 'PASSWORD_MISMATCH');
    }

    const passwordHash = await hashPassword(password);

    // Double-check right before insert to prevent concurrent admin creation
    const recheckCount = await UserModel.countDocuments();
    if (recheckCount > 0) {
      throw new AppError(
        'Administrator account already exists. Public registration is disabled.',
        403,
        'SETUP_ALREADY_COMPLETED'
      );
    }

    const created = await UserModel.create({
      username,
      usernameLower: username.toLowerCase(),
      email,
      emailLower: email.toLowerCase(),
      fullName,
      passwordHash,
      role: 'admin',
      tokenVersion: 1,
    });

    res.status(201).json({
      setupComplete: true,
      authenticated: false,
      username: created.username,
      email: created.email,
      message: 'Administrator account created successfully. Please sign in.',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    await ensureDbReady();

    const userCount = await UserModel.countDocuments();
    if (userCount === 0) {
      throw new AppError('System setup is required before signing in.', 400, 'SETUP_REQUIRED');
    }

    const identifier = requireNonEmptyString(req.body?.username, 'Username or Gmail', 160);
    const identifierLower = identifier.toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      throw new AppError('Password is required.', 400, 'VALIDATION_ERROR');
    }

    const attemptKey = getClientAttemptKey(req, identifierLower);
    const rateCheck = await checkLoginRateLimit(attemptKey);
    if (rateCheck.blocked) {
      const mins = Math.ceil(rateCheck.remainingSeconds / 60);
      throw new AppError(
        `Too many failed login attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
        429,
        'RATE_LIMITED'
      );
    }

    const userDoc = await UserModel.findOne({
      $or: [{ usernameLower: identifierLower }, { emailLower: identifierLower }],
    }).populate('assignedVehicleId', 'name plateNumber');

    const validPassword = userDoc ? await verifyPassword(password, userDoc.passwordHash) : false;

    if (!userDoc || !validPassword) {
      const attemptState = await recordFailedLoginAttempt(attemptKey);
      if (attemptState.locked) {
        throw new AppError(
          'Account temporarily locked due to 5 failed login attempts. Please wait 15 minutes.',
          429,
          'RATE_LIMITED'
        );
      }
      throw new AppError(
        `Invalid username, Gmail, or password. ${attemptState.remainingAttempts} attempt${
          attemptState.remainingAttempts === 1 ? '' : 's'
        } remaining before lockout.`,
        401,
        'INVALID_CREDENTIALS'
      );
    }

    if (userDoc.isActive === false) {
      throw new AppError(
        'This driver account has been deactivated by an administrator.',
        403,
        'ACCOUNT_DISABLED'
      );
    }

    await clearFailedLoginAttempts(attemptKey);

    const authUser = formatAuthenticatedUser(
      userDoc as unknown as Parameters<typeof formatAuthenticatedUser>[0]
    );

    const token = signAuthToken(authUser);
    clearAuthCookie(res);

    res.json({
      authenticated: true,
      token,
      user: authUser,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ success: true });
});

router.post('/update-email', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    await ensureDbReady();
    const userId = req.user!.id;
    const email = requireValidEmail(req.body?.email, 'Gmail');
    const emailLower = email.toLowerCase();

    const duplicate = await UserModel.findOne({
      emailLower,
      _id: { $ne: userId },
    })
      .select('_id')
      .lean();
    if (duplicate) {
      throw new AppError(
        'This Gmail address is already linked to another account.',
        409,
        'DUPLICATE_EMAIL'
      );
    }

    const userDoc = await UserModel.findByIdAndUpdate(
      userId,
      { $set: { email, emailLower } },
      { new: true }
    ).populate('assignedVehicleId', 'name plateNumber');

    if (!userDoc) {
      throw new AppError('User account not found.', 404, 'NOT_FOUND');
    }

    const updatedUser = formatAuthenticatedUser(
      userDoc as unknown as Parameters<typeof formatAuthenticatedUser>[0]
    );

    res.json({
      success: true,
      email: updatedUser.email,
      user: updatedUser,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', async (req, res, next) => {
  try {
    await ensureDbReady();

    const email = requireValidEmail(req.body?.email, 'Gmail');
    const emailLower = email.toLowerCase();
    const lang = req.body?.lang === 'en' ? 'en' : 'so';

    if (!isEmailConfigured()) {
      throw new AppError(
        'Gmail/SMTP sending is not configured yet on the server (SMTP_USER / SMTP_PASS).',
        503,
        'EMAIL_NOT_CONFIGURED'
      );
    }

    const rateKey = getClientAttemptKey(req, `reset-request:${emailLower}`);
    const rateCheck = await checkLoginRateLimit(rateKey);
    if (rateCheck.blocked) {
      const mins = Math.ceil(rateCheck.remainingSeconds / 60);
      throw new AppError(
        `Too many code requests. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
        429,
        'RATE_LIMITED'
      );
    }

    await recordFailedLoginAttempt(rateKey);

    const userDoc = await UserModel.findOne({ emailLower })
      .select('_id fullName email isActive')
      .lean();

    if (userDoc && userDoc.isActive !== false && userDoc.email) {
      const code = crypto.randomInt(100000, 1000000).toString();
      const userIdStr = userDoc._id.toString();
      const codeHash = hashResetCode(userIdStr, code);

      await PasswordResetCodeModel.deleteMany({ userId: userDoc._id });
      await PasswordResetCodeModel.create({
        userId: userDoc._id,
        emailLower,
        codeHash,
        attempts: 0,
        usedAt: null,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      });

      await sendPasswordResetCodeEmail({
        toEmail: userDoc.email,
        fullName: userDoc.fullName,
        code,
        lang,
      });
    }

    res.json({
      success: true,
      message: 'If that Gmail is registered, a 6-digit verification code has been sent.',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    await ensureDbReady();

    const email = requireValidEmail(req.body?.email, 'Gmail');
    const emailLower = email.toLowerCase();
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!/^\d{6}$/.test(code)) {
      throw new AppError('Verification code must be a valid 6-digit number.', 400, 'INVALID_CODE');
    }

    const strengthError = validatePasswordStrength(newPassword);
    if (strengthError) {
      throw new AppError(strengthError, 400, 'WEAK_PASSWORD');
    }

    if (newPassword !== confirmPassword) {
      throw new AppError('New password confirmation does not match.', 400, 'PASSWORD_MISMATCH');
    }

    const userDoc = await UserModel.findOne({ emailLower });
    if (!userDoc || userDoc.isActive === false) {
      throw new AppError('Invalid or expired verification code.', 400, 'INVALID_CODE');
    }

    const resetDoc = await PasswordResetCodeModel.findOne({
      userId: userDoc._id,
      emailLower,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });

    if (!resetDoc) {
      throw new AppError(
        'Verification code has expired or was not found. Request a new code.',
        400,
        'CODE_EXPIRED'
      );
    }

    if (resetDoc.attempts >= 5) {
      await PasswordResetCodeModel.deleteOne({ _id: resetDoc._id });
      throw new AppError(
        'Too many incorrect code attempts. Please request a new verification code.',
        429,
        'RATE_LIMITED'
      );
    }

    const validCode = verifyResetCodeHash(userDoc._id.toString(), code, resetDoc.codeHash);
    if (!validCode) {
      resetDoc.attempts += 1;
      await resetDoc.save();
      const remaining = Math.max(0, 5 - resetDoc.attempts);
      throw new AppError(
        remaining > 0
          ? `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          : 'Too many incorrect code attempts. Please request a new verification code.',
        400,
        'INVALID_CODE'
      );
    }

    userDoc.passwordHash = await hashPassword(newPassword);
    userDoc.tokenVersion = (userDoc.tokenVersion ?? 1) + 1;
    await userDoc.save();

    resetDoc.usedAt = new Date();
    await resetDoc.save();

    await Promise.all([
      clearFailedLoginAttempts(getClientAttemptKey(req, emailLower)),
      clearFailedLoginAttempts(getClientAttemptKey(req, userDoc.usernameLower)),
      clearFailedLoginAttempts(getClientAttemptKey(req, `reset-request:${emailLower}`)),
    ]);

    res.json({
      success: true,
      message: 'Password updated successfully. You can now sign in with your new password.',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    await ensureDbReady();
    const userId = req.user!.id;

    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!currentPassword) {
      throw new AppError('Current password is required.', 400, 'VALIDATION_ERROR');
    }

    const strengthError = validatePasswordStrength(newPassword);
    if (strengthError) {
      throw new AppError(strengthError, 400, 'WEAK_PASSWORD');
    }

    if (newPassword !== confirmPassword) {
      throw new AppError('New password confirmation does not match.', 400, 'PASSWORD_MISMATCH');
    }

    if (currentPassword === newPassword) {
      throw new AppError(
        'New password must be different from your current password.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const userDoc = await UserModel.findById(userId).populate(
      'assignedVehicleId',
      'name plateNumber'
    );
    if (!userDoc) {
      throw new AppError('User account not found.', 404, 'NOT_FOUND');
    }

    const matches = await verifyPassword(currentPassword, userDoc.passwordHash);
    if (!matches) {
      throw new AppError('Current password is incorrect.', 401, 'INVALID_CREDENTIALS');
    }

    userDoc.passwordHash = await hashPassword(newPassword);
    userDoc.tokenVersion = (userDoc.tokenVersion ?? 1) + 1;
    await userDoc.save();

    const updatedUser = formatAuthenticatedUser(
      userDoc as unknown as Parameters<typeof formatAuthenticatedUser>[0]
    );

    const newToken = signAuthToken(updatedUser);
    clearAuthCookie(res);

    res.json({
      success: true,
      token: newToken,
      message: 'Password updated successfully.',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
