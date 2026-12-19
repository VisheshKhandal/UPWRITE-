import { synthesisAIService } from "../services/synthesisAI.service";
import { synthesisService } from "../services/synthesis.service";
import { synthesisSourceService } from "../services/synthesisSource.service";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { routeParam } from "../utils/request";
import type { SynthesisSourcesQueryInput } from "../validations/synthesis.validation";

export const synthesisController = {
  dashboard: asyncHandler(async (req, res) => {
    const result = await synthesisService.getDashboard(req.user!.id, req.query as Record<string, unknown>);
    return sendSuccess(res, result, "Synthesis dashboard", 200, result.meta);
  }),

  sources: asyncHandler(async (req, res) => {
    const result = await synthesisSourceService.listAvailableSources(
      req.user!.id,
      req.query as unknown as SynthesisSourcesQueryInput
    );
    return sendSuccess(res, result, "Available synthesis sources", 200, result.meta);
  }),

  publicList: asyncHandler(async (req, res) => {
    const result = await synthesisService.listPublic(req.query as Record<string, unknown>);
    return sendSuccess(res, result.items, "Published syntheses", 200, result.meta);
  }),

  publicById: asyncHandler(async (req, res) => {
    const doc = await synthesisService.getPublicById(routeParam(req, "id"));
    return sendSuccess(res, doc, "Published synthesis");
  }),

  create: asyncHandler(async (req, res) => {
    const result = await synthesisService.create(req.user!.id, req.body);
    return sendSuccess(res, result, "Synthesis draft created", 201);
  }),

  getById: asyncHandler(async (req, res) => {
    const result = await synthesisService.getById(routeParam(req, "id"), req.user!.id);
    return sendSuccess(res, result, "Synthesis document");
  }),

  updateSources: asyncHandler(async (req, res) => {
    const result = await synthesisService.updateSources(routeParam(req, "id"), req.user!.id, req.body);
    return sendSuccess(res, result, "Synthesis sources updated");
  }),

  analyze: asyncHandler(async (req, res) => {
    const headerReqId = req.header("x-request-id")?.trim();
    const body = headerReqId && !req.body.clientRequestId ? { ...req.body, clientRequestId: headerReqId } : req.body;
    const result = await synthesisAIService.analyzeSources(routeParam(req, "id"), req.user!.id, body);
    if (result.requestId) res.setHeader("X-Request-Id", result.requestId);
    return sendSuccess(res, result, "Sources analyzed");
  }),

  generate: asyncHandler(async (req, res) => {
    const headerReqId = req.header("x-request-id")?.trim();
    const body = headerReqId && !req.body.clientRequestId ? { ...req.body, clientRequestId: headerReqId } : req.body;
    const result = await synthesisAIService.generateDraft(routeParam(req, "id"), req.user!.id, body);
    if (result.requestId) res.setHeader("X-Request-Id", result.requestId);
    return sendSuccess(res, result, "Synthesis draft generated");
  }),

  assist: asyncHandler(async (req, res) => {
    const headerReqId = req.header("x-request-id")?.trim();
    const body = headerReqId && !req.body.clientRequestId ? { ...req.body, clientRequestId: headerReqId } : req.body;
    const result = await synthesisAIService.assistSection(routeParam(req, "id"), req.user!.id, body);
    if (result.requestId) res.setHeader("X-Request-Id", result.requestId);
    return sendSuccess(res, result, "AI writing suggestion ready");
  }),

  update: asyncHandler(async (req, res) => {
    const updated = await synthesisService.updateDocument(routeParam(req, "id"), req.user!.id, req.body);
    return sendSuccess(res, updated, "Synthesis saved");
  }),

  preview: asyncHandler(async (req, res) => {
    const result = await synthesisService.preview(routeParam(req, "id"), req.user!.id);
    return sendSuccess(res, result, "Synthesis publication preview");
  }),

  publish: asyncHandler(async (req, res) => {
    const result = await synthesisService.publish(routeParam(req, "id"), req.user!.id, req.body);
    return sendSuccess(res, result, "Synthesis published");
  }),

  unpublish: asyncHandler(async (req, res) => {
    const updated = await synthesisService.unpublish(routeParam(req, "id"), req.user!.id);
    return sendSuccess(res, updated, "Synthesis moved back to drafts");
  }),

  archive: asyncHandler(async (req, res) => {
    const updated = await synthesisService.archive(routeParam(req, "id"), req.user!.id);
    return sendSuccess(res, updated, "Synthesis archived");
  }),

  restore: asyncHandler(async (req, res) => {
    const updated = await synthesisService.restore(routeParam(req, "id"), req.user!.id);
    return sendSuccess(res, updated, "Synthesis restored to draft");
  }),

  remove: asyncHandler(async (req, res) => {
    await synthesisService.remove(routeParam(req, "id"), req.user!.id);
    return sendSuccess(res, null, "Synthesis deleted");
  }),

  listCollections: asyncHandler(async (req, res) => {
    const collections = await synthesisService.listCollections(req.user!.id);
    return sendSuccess(res, collections, "Source collections");
  }),

  getCollectionById: asyncHandler(async (req, res) => {
    const result = await synthesisService.getCollectionById(routeParam(req, "id"), req.user!.id);
    return sendSuccess(res, result, "Source collection");
  }),

  createCollection: asyncHandler(async (req, res) => {
    const created = await synthesisService.createCollection(req.user!.id, req.body);
    return sendSuccess(res, created, "Source collection created", 201);
  }),

  updateCollection: asyncHandler(async (req, res) => {
    const updated = await synthesisService.updateCollection(routeParam(req, "id"), req.user!.id, req.body);
    return sendSuccess(res, updated, "Source collection updated");
  }),

  deleteCollection: asyncHandler(async (req, res) => {
    await synthesisService.deleteCollection(routeParam(req, "id"), req.user!.id);
    return sendSuccess(res, null, "Source collection deleted");
  })
};
