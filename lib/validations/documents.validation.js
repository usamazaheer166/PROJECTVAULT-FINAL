import { v } from "../server/validation.js";
import { DOCUMENT_CATEGORIES } from "../server/constants.js";
import { enumParam, uuidParam } from "./common.validation.js";

export const DOCUMENT_PAGING = { sortable: ["created_at", "file_name", "file_size"], defaultSort: "created_at", defaultDir: "desc" };
export const documentFilters = (sp) => ({ projectId: uuidParam(sp, "projectId"), submissionId: uuidParam(sp, "submissionId"), category: enumParam(sp, "category", DOCUMENT_CATEGORIES) });
const common = { projectId: v.uuid(), submissionId: v.uuid().nullable().optional(), category: v.oneOf(DOCUMENT_CATEGORIES) };
export const uploadUrlBody = { ...common, fileName: v.string({ min: 3, max: 255 }), mimeType: v.string({ min: 3, max: 150 }), size: v.int({ min: 1, max: 52428800 }) };
export const registerBody = { ...common, filePath: v.string({ min: 10, max: 600 }), fileName: v.string({ min: 3, max: 255 }), mimeType: v.string({ min: 3, max: 150 }), size: v.int({ min: 1, max: 52428800 }) };
export const NOTIFICATION_PAGING = { sortable: ["created_at"], defaultSort: "created_at", defaultDir: "desc" };
