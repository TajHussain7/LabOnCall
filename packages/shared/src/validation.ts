import { z } from 'zod';
import { isValidPkPhone, normalizePkPhone } from './phone.js';
import { BOOKING_STATUSES } from './status-machine.js';
import { USER_ROLES } from './permissions.js';

export const pkPhoneSchema = z
  .string()
  .trim()
  .refine(isValidPkPhone, 'Enter an 11-digit mobile number, like 0300 1234567.')
  .transform((val) => normalizePkPhone(val)!);

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, 'Name must be at least 2 characters.')
  .max(80, 'Name must be at most 80 characters.')
  .regex(/^[A-Za-z\s.'-]+$/, 'Use letters, spaces, dots, hyphens, or apostrophes only.');

export const patientSchema = z.object({
  name: fullNameSchema,
  age: z.coerce.number().int().min(0, 'Age must be 0 or above.').max(120, 'Age must be 120 or below.').optional().nullable(),
  gender: z.enum(['male', 'female', 'other']).optional().nullable(),
});

export const bookingItemInputSchema = z.object({
  type: z.enum(['service', 'package']),
  id: z.coerce.number().int().positive(),
  patientIndexes: z.array(z.coerce.number().int().min(0).max(7)).min(1).max(8).optional(),
});

export const prescriptionFileInputSchema = z.object({
  storageKey: z.string().min(3).max(300),
  mimeType: z.enum(['image/jpeg', 'image/png', 'application/pdf']),
  sizeBytes: z.coerce.number().int().min(1).max(5 * 1024 * 1024),
});

export const createBookingSchema = z.object({
  contact: z.object({
    name: fullNameSchema,
    phone: pkPhoneSchema,
    email: z
      .string()
      .trim()
      .email('Enter a valid email address.')
      .optional()
      .nullable()
      .or(z.literal('').transform(() => null)),
  }),
  address: z.object({
    areaId: z.coerce.number().int().positive('Please select your Lahore area.'),
    line: z
      .string()
      .trim()
      .min(10, 'Enter at least 10 characters for your house and street address.')
      .max(250, 'Address must be at most 250 characters.'),
    landmark: z.string().trim().max(120, 'Landmark must be at most 120 characters.').optional().nullable(),
  }),
  schedule: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid collection date.'),
    slotId: z.coerce.number().int().positive('Please pick a time slot.'),
  }),
  patients: z.array(patientSchema).min(1, 'Add at least 1 patient.').max(8, 'Maximum 8 patients per booking.'),
  items: z.array(bookingItemInputSchema).min(1, 'Select at least 1 test or package.').max(20, 'Maximum 20 items per booking.'),
  notes: z.string().trim().max(500, 'Notes must be at most 500 characters.').optional().nullable(),
  prescriptionFiles: z.array(prescriptionFileInputSchema).max(3).optional().default([]),
  consent: z.literal(true, {
    errorMap: () => ({ message: 'Please agree to the Privacy Policy and Terms to continue.' }),
  }),
  website: z.string().max(0).optional(), // honeypot
  captchaToken: z.string().optional(),
});

export const trackBookingSchema = z.object({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^LOC-\d{6}-\d{4}$/, 'Enter a valid reference like LOC-261210-0007.'),
  phone: pkPhoneSchema,
});

export const adminStatusTransitionSchema = z.object({
  status: z.enum(BOOKING_STATUSES),
  reason: z.string().trim().max(500).optional(),
  isChargeableCancel: z.boolean().optional(),
  reschedule: z
    .object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      slotId: z.coerce.number().int().positive(),
    })
    .optional(),
});

export const serviceUpsertSchema = z.object({
  categoryId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().min(2).max(160).regex(/^[a-z0-9-]+$/),
  shortDescription: z.string().trim().max(320).optional().nullable(),
  description: z.string().trim().max(8000).optional().nullable(),
  sampleType: z.string().trim().max(80).optional().nullable(),
  preparation: z.string().trim().max(500).optional().nullable(),
  turnaroundText: z.string().trim().max(100).optional().nullable(),
  price: z.coerce.number().int().min(0),
  compareAtPrice: z.coerce.number().int().min(0).optional().nullable(),
  keywords: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  isActive: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  sortOrder: z.coerce.number().int().default(0),
  seoTitle: z.string().trim().max(160).optional().nullable(),
  seoDescription: z.string().trim().max(320).optional().nullable(),
});

export const packageUpsertSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().min(2).max(160).regex(/^[a-z0-9-]+$/),
  shortDescription: z.string().trim().max(320).optional().nullable(),
  description: z.string().trim().max(8000).optional().nullable(),
  price: z.coerce.number().int().min(0),
  serviceIds: z.array(z.coerce.number().int().positive()).min(1),
  isActive: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  sortOrder: z.coerce.number().int().default(0),
});

export const areaUpsertSchema = z.object({
  name: z.string().trim().min(2).max(120),
  extraFee: z.coerce.number().int().min(0).optional().nullable(),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(0),
});

export const slotTemplateUpsertSchema = z.object({
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  capacity: z.coerce.number().int().min(0).max(100),
  isActive: z.boolean().default(true),
});

export const slotOverrideUpsertSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slotTemplateId: z.coerce.number().int().positive().optional().nullable(),
  isClosed: z.boolean().default(false),
  capacity: z.coerce.number().int().min(0).max(100).optional().nullable(),
  note: z.string().trim().max(240).optional().nullable(),
});

export const staffCreateSchema = z.object({
  email: z.string().trim().email(),
  fullName: fullNameSchema,
  phone: pkPhoneSchema.optional().nullable(),
  role: z.enum(USER_ROLES),
  password: z.string().min(10, 'Password must be at least 10 characters.'),
  isActive: z.boolean().default(true),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type TrackBookingInput = z.infer<typeof trackBookingSchema>;
export type ServiceUpsertInput = z.infer<typeof serviceUpsertSchema>;
export type PackageUpsertInput = z.infer<typeof packageUpsertSchema>;
