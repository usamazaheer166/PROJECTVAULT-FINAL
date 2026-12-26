import { parsePagination, enumParam, uuidParam, dateParam, boolParam } from "../server/pagination.js";
export { parsePagination, enumParam, uuidParam, dateParam, boolParam };
export const search = (sp) => sp.get("search") ?? sp.get("q");
