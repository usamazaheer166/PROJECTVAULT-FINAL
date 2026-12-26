// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok, created } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/evaluations.service.js";
import * as wv from "../../../../lib/validations/work.validation.js";

export const GET = route({}, async ({ ctx, params }) => ok(await svc.getEvaluation(ctx, params.id), "Evaluation retrieved"));
/** Marks are immutable in the DB; PATCH creates the next revision (unreleased until released again). */
export const PATCH = route({ roles: ["worker", "admin"], rateLimit: "sensitive", body: wv.reviseEvaluationBody, bodyOptions: { requireAtLeastOne: true } }, async ({ ctx, params, body }) =>
  created(await svc.reviseEvaluation(ctx, params.id, body), "Evaluation revision created"));
