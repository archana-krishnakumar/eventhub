import { z } from "zod";

export const uuidSchema = z.string().regex(
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  "A valid student ID is required",
);

export const studentCreateSchema = z.object({
  full_name: z.string().trim().min(1).max(150),
  email: z.string().trim().email().max(255),
  phone: z.union([z.string().trim().max(50), z.null()]).optional(),
  department: z.union([z.string().trim().max(100), z.null()]).optional(),
  academic_year: z.union([z.string().trim().max(50), z.null()]).optional(),
}).strict();

export const studentUpdateSchema = z.object({
  full_name: z.string().trim().min(1).max(150).optional(),
  phone: z.union([z.string().trim().max(50), z.null()]).optional(),
  department: z.union([z.string().trim().max(100), z.null()]).optional(),
  academic_year: z.union([z.string().trim().max(50), z.null()]).optional(),
}).strict().refine(
  (value) => Object.keys(value).length > 0,
  "At least one student field is required",
);

export const studentListSchema = z.object({
  search: z.string().trim().max(200).optional(),
  department: z.string().trim().max(100).optional(),
  year: z.string().trim().max(50).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});