import { v } from "../server/validation.js";

export const createConversationBody = {
  title: v.string({ min: 1, max: 120 }).optional(),
};

export const updateConversationBody = {
  title: v.string({ min: 1, max: 120 }),
};

export const sendMessageBody = {
  content: v.string({ min: 1, max: 2000 }),
};
