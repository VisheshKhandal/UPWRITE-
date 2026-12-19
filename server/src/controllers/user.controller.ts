import { portfolioService } from "../services/portfolio.service";
import { userService } from "../services/user.service";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { routeParam } from "../utils/request";

export const userController = {
  list: asyncHandler(async (req, res) => {
    const result = await userService.list(req);
    return sendSuccess(res, result.items, "Users", 200, result.meta);
  }),

  getProfile: asyncHandler(async (req, res) => {
    const user = await userService.getByUsername(routeParam(req, "username"), req.user?.id);
    return sendSuccess(res, user, "Profile");
  }),

  updateProfile: asyncHandler(async (req, res) => {
    const user = await userService.updateProfile(req.user!.id, req.body);
    return sendSuccess(res, user, "Profile updated");
  }),

  getPublicPortfolio: asyncHandler(async (req, res) => {
    const portfolio = await portfolioService.getPublicPortfolio(
      routeParam(req, "username"),
      req.user?.id
    );
    return sendSuccess(res, portfolio, "Knowledge portfolio");
  }),

  getMyPortfolio: asyncHandler(async (req, res) => {
    const workspace = await portfolioService.getOwnerPortfolioWorkspace(req.user!.id);
    return sendSuccess(res, workspace, "Portfolio settings");
  }),

  updateMyPortfolio: asyncHandler(async (req, res) => {
    const updated = await portfolioService.updatePortfolioSettings(req.user!.id, req.body);
    return sendSuccess(res, updated, "Knowledge portfolio updated");
  })
};
