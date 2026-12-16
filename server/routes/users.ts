import { Router } from 'express';
import { DailyWorkModel, ExpenseModel, UserModel, VehicleModel } from '../db.ts';
import {
  AppError,
  hashPassword,
  requireAdmin,
  requireAuth,
  validatePasswordStrength,
} from '../security.ts';
import {
  optionalPhotoDataUrl,
  optionalString,
  optionalValidEmail,
  requireNonEmptyString,
  requireObjectId,
  requireValidEmail,
} from '../validation.ts';

const router = Router();
router.use(requireAuth, requireAdmin);

interface PopulatedVehicle {
  _id: { toString(): string };
  name: string;
  plateNumber: string;
}

function serializeDriver(
  u: {
    _id: { toString(): string };
    username: string;
    email?: string;
    fullName: string;
    phone?: string;
    photo?: string;
    driverIdNumber?: string;
    driverIdPhoto?: string;
    role: string;
    assignedVehicleId?: PopulatedVehicle | { toString(): string } | null;
    isActive?: boolean;
    createdAt: Date;
    updatedAt: Date;
  },
  counts?: { workCount: number; expenseCount: number }
) {
  const veh =
    u.assignedVehicleId &&
    typeof u.assignedVehicleId === 'object' &&
    'plateNumber' in u.assignedVehicleId
      ? u.assignedVehicleId
      : null;

  return {
    id: u._id.toString(),
    username: u.username,
    email: u.email || '',
    full_name: u.fullName,
    phone: u.phone || '',
    photo: u.photo || '',
    driver_id_number: u.driverIdNumber || '',
    driver_id_photo: u.driverIdPhoto || '',
    role: 'driver' as const,
    assigned_vehicle_id: veh
      ? veh._id.toString()
      : u.assignedVehicleId
      ? u.assignedVehicleId.toString()
      : null,
    assigned_vehicle_name: veh ? veh.name : null,
    assigned_vehicle_plate: veh ? veh.plateNumber : null,
    is_active: u.isActive !== false,
    work_count: counts?.workCount ?? 0,
    expense_count: counts?.expenseCount ?? 0,
    created_at: u.createdAt.toISOString(),
    updated_at: u.updatedAt.toISOString(),
  };
}

router.get('/', async (_req, res, next) => {
  try {
    const [drivers, workCounts, expenseCounts] = await Promise.all([
      UserModel.find({ role: 'driver' })
        .select(
          'username email fullName phone photo driverIdNumber driverIdPhoto role assignedVehicleId isActive createdAt updatedAt'
        )
        .populate('assignedVehicleId', 'name plateNumber')
        .sort({ createdAt: -1 })
        .lean(),
      DailyWorkModel.aggregate<{ _id: { toString(): string }; count: number }>([
        { $match: { submittedByUserId: { $ne: null } } },
        { $group: { _id: '$submittedByUserId', count: { $sum: 1 } } },
      ]),
      ExpenseModel.aggregate<{ _id: { toString(): string }; count: number }>([
        { $match: { submittedByUserId: { $ne: null } } },
        { $group: { _id: '$submittedByUserId', count: { $sum: 1 } } },
      ]),
    ]);

    const workMap = new Map(workCounts.map((w) => [w._id.toString(), w.count]));
    const expMap = new Map(expenseCounts.map((e) => [e._id.toString(), e.count]));

    res.json({
      drivers: drivers.map((d) => {
        const id = d._id.toString();
        return serializeDriver(d as unknown as Parameters<typeof serializeDriver>[0], {
          workCount: workMap.get(id) ?? 0,
          expenseCount: expMap.get(id) ?? 0,
        });
      }),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const username = requireNonEmptyString(req.body?.username, 'Username', 50);
    if (!/^[a-zA-Z0-9_.-]{3,50}$/.test(username)) {
      throw new AppError(
        'Username must be 3 to 50 characters using letters, numbers, dots, underscores, or hyphens.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const email = requireValidEmail(req.body?.email, 'Gmail');
    const emailLower = email.toLowerCase();
    const fullName = requireNonEmptyString(req.body?.full_name, 'Full Name', 100);
    const phone = optionalString(req.body?.phone, 40);
    const photo = optionalPhotoDataUrl(req.body?.photo, 'Driver photo');
    const driverIdNumber = optionalString(req.body?.driver_id_number, 60);
    const driverIdPhoto = optionalPhotoDataUrl(req.body?.driver_id_photo, 'Driver ID photo');
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const isActive = req.body?.is_active !== false;

    const strengthError = validatePasswordStrength(password);
    if (strengthError) {
      throw new AppError(strengthError, 400, 'WEAK_PASSWORD');
    }

    const rawVehicleId = req.body?.assigned_vehicle_id;
    let assignedVehicleId: ReturnType<typeof requireObjectId> | null = null;
    if (typeof rawVehicleId === 'string' && rawVehicleId.trim() && rawVehicleId !== 'none') {
      assignedVehicleId = requireObjectId(rawVehicleId, 'Assigned Vehicle');
      const veh = await VehicleModel.findById(assignedVehicleId).select('_id').lean();
      if (!veh) {
        throw new AppError('Assigned vehicle was not found.', 404, 'VEHICLE_NOT_FOUND');
      }
    }

    const [existing, existingEmail] = await Promise.all([
      UserModel.findOne({ usernameLower: username.toLowerCase() }).select('_id').lean(),
      UserModel.findOne({ emailLower }).select('_id').lean(),
    ]);
    if (existing) {
      throw new AppError(
        `Username "${username}" is already taken.`,
        409,
        'DUPLICATE_USERNAME'
      );
    }
    if (existingEmail) {
      throw new AppError(
        `Gmail "${email}" is already registered to another account.`,
        409,
        'DUPLICATE_EMAIL'
      );
    }

    const passwordHash = await hashPassword(password);
    const created = await UserModel.create({
      username,
      usernameLower: username.toLowerCase(),
      email,
      emailLower,
      fullName,
      phone,
      photo,
      driverIdNumber,
      driverIdPhoto,
      passwordHash,
      role: 'driver',
      assignedVehicleId,
      isActive,
      tokenVersion: 1,
    });

    await created.populate('assignedVehicleId', 'name plateNumber');

    res.status(201).json({
      driver: serializeDriver(created as unknown as Parameters<typeof serializeDriver>[0]),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = requireObjectId(req.params.id, 'Driver User ID');
    const existing = await UserModel.findOne({ _id: id, role: 'driver' });
    if (!existing) {
      throw new AppError('Driver user account not found.', 404, 'NOT_FOUND');
    }

    const fullName = requireNonEmptyString(req.body?.full_name, 'Full Name', 100);
    const phone = optionalString(req.body?.phone, 40);
    const hasEmailField = req.body && Object.prototype.hasOwnProperty.call(req.body, 'email');
    const email = hasEmailField ? optionalValidEmail(req.body.email, 'Gmail') : existing.email || '';
    const emailLower = email.toLowerCase();
    const isActive = req.body?.is_active !== false;
    const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (emailLower) {
      const dupEmail = await UserModel.findOne({
        emailLower,
        _id: { $ne: id },
      })
        .select('_id')
        .lean();
      if (dupEmail) {
        throw new AppError(
          `Gmail "${email}" is already registered to another account.`,
          409,
          'DUPLICATE_EMAIL'
        );
      }
    }

    const rawVehicleId = req.body?.assigned_vehicle_id;
    let assignedVehicleId: ReturnType<typeof requireObjectId> | null = null;
    if (typeof rawVehicleId === 'string' && rawVehicleId.trim() && rawVehicleId !== 'none') {
      assignedVehicleId = requireObjectId(rawVehicleId, 'Assigned Vehicle');
      const veh = await VehicleModel.findById(assignedVehicleId).select('_id').lean();
      if (!veh) {
        throw new AppError('Assigned vehicle was not found.', 404, 'VEHICLE_NOT_FOUND');
      }
    }

    if (newPassword) {
      const strengthError = validatePasswordStrength(newPassword);
      if (strengthError) {
        throw new AppError(strengthError, 400, 'WEAK_PASSWORD');
      }
      existing.passwordHash = await hashPassword(newPassword);
      existing.tokenVersion = (existing.tokenVersion ?? 1) + 1;
    } else if (existing.isActive && !isActive) {
      // Invalidate active sessions immediately on deactivation
      existing.tokenVersion = (existing.tokenVersion ?? 1) + 1;
    }

    existing.fullName = fullName;
    existing.phone = phone;
    if (hasEmailField) {
      existing.email = email;
      existing.emailLower = emailLower;
    }
    if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'photo')) {
      existing.photo = optionalPhotoDataUrl(req.body.photo, 'Driver photo');
    }
    if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'driver_id_number')) {
      existing.driverIdNumber = optionalString(req.body.driver_id_number, 60);
    }
    if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'driver_id_photo')) {
      existing.driverIdPhoto = optionalPhotoDataUrl(req.body.driver_id_photo, 'Driver ID photo');
    }
    existing.assignedVehicleId = assignedVehicleId;
    existing.isActive = isActive;
    await existing.save();

    await existing.populate('assignedVehicleId', 'name plateNumber');

    const [workCount, expenseCount] = await Promise.all([
      DailyWorkModel.countDocuments({ submittedByUserId: id }),
      ExpenseModel.countDocuments({ submittedByUserId: id }),
    ]);

    res.json({
      driver: serializeDriver(existing as unknown as Parameters<typeof serializeDriver>[0], {
        workCount,
        expenseCount,
      }),
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = requireObjectId(req.params.id, 'Driver User ID');
    const existing = await UserModel.findOne({ _id: id, role: 'driver' })
      .select('fullName')
      .lean();
    if (!existing) {
      throw new AppError('Driver user account not found.', 404, 'NOT_FOUND');
    }

    const [workCount, expenseCount] = await Promise.all([
      DailyWorkModel.countDocuments({ submittedByUserId: id }),
      ExpenseModel.countDocuments({ submittedByUserId: id }),
    ]);

    if (workCount > 0 || expenseCount > 0) {
      throw new AppError(
        `Cannot delete "${existing.fullName}" because they have submitted work or expense records. Deactivate their account instead.`,
        409,
        'DRIVER_HAS_RECORDS'
      );
    }

    await UserModel.deleteOne({ _id: id });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
