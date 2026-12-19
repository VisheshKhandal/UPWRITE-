import { postService } from "../services/post.service";
import { resolvePublicUpwriteArticle } from "../services/postSources.service";
import { urlPreviewService } from "../services/urlPreview.service";
import { AppError } from "../utils/AppError";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { routeParam } from "../utils/request";
import { SourceUrlValidationError } from "../utils/sourceUrl";

export const postController = {
  create: asyncHandler(async (req, res) => {
    const post = await postService.create(req.user!.id, req.body);
    return sendSuccess(res, post, "Post created", 201);
  }),

  list: asyncHandler(async (req, res) => {
    const result = await postService.list(req, req.user?.id);
    return sendSuccess(res, result.items, "Posts", 200, result.meta);
  }),

  getById: asyncHandler(async (req, res) => {
    const post = await postService.getById(routeParam(req, "id"), req.user?.id);
    return sendSuccess(res, post, "Post");
  }),

  update: asyncHandler(async (req, res) => {
    const post = await postService.update(routeParam(req, "id"), req.user!.id, req.body);
    return sendSuccess(res, post, "Post updated");
  }),

  remove: asyncHandler(async (req, res) => {
    await postService.remove(routeParam(req, "id"), req.user!.id);
    return sendSuccess(res, null, "Post deleted");
  }),

  previewSource: asyncHandler(async (req, res) => {
    try {
      const preview = await urlPreviewService.fetchPreview(String(req.body.url));
      return sendSuccess(res, preview, "Source preview");
    } catch (error) {
      if (error instanceof SourceUrlValidationError) {
        throw new AppError(error.message, 400, error.code);
      }
      throw error;
    }
  }),

  resolveArticleSource: asyncHandler(async (req, res) => {
    const articleId = req.query.articleId ? String(req.query.articleId) : undefined;
    const url = req.query.url ? String(req.query.url) : undefined;
    const resolved = await resolvePublicUpwriteArticle({ articleId, url });
    if (!resolved) {
      throw new AppError("Article not found or unavailable", 404);
    }
    return sendSuccess(res, resolved, "Article source resolved");
  })
};
