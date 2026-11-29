import { authenticateToken } from "../../middleware/auth";
import "../../utils/xenForms"; // registers the "xenforms" upload source (pictures paid by the form's owner)
import { registerPublicFormRoutes } from "./public";
import { registerFormRoutes } from "./forms";
import { registerFormSharingRoutes } from "./sharing";
import { registerFormResponseRoutes } from "./responses";
import { registerFormImageRoutes } from "./images";

// XenForms: build a form, share a link anyone can fill in, read the answers.
module.exports = function (app: any) {
  // Filling in a form needs no account (unless the form asks for one).
  registerPublicFormRoutes(app);

  app.use("/api/xenforms", authenticateToken);
  registerFormRoutes(app);
  registerFormSharingRoutes(app);
  // Literal /responses/summary, /export and /release are registered before /responses/:responseId inside.
  registerFormResponseRoutes(app);
  registerFormImageRoutes(app);
};
