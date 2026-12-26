import { v } from "../server/validation.js";
export const contactBody = {
  name: v.string({ min: 2, max: 120 }),
  email: v.email(),
  institution: v.string({ max: 160 }).nullable().optional(),
  subject: v.string({ min: 3, max: 160 }),
  message: v.string({ min: 20, max: 5000 }),
};
