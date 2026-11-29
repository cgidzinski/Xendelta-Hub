import { Route } from "react-router-dom";
import { lazyPage } from "../../../utils/lazyPage";

const FormsList = lazyPage(() => import("./FormsList"));
const FormEditor = lazyPage(() => import("./FormEditor"));
const QuestionsTab = lazyPage(() => import("./editor/QuestionsTab"));
const ResponsesTab = lazyPage(() => import("./responses/ResponsesTab"));
const SettingsTab = lazyPage(() => import("./settings/SettingsTab"));
const FormPreview = lazyPage(() => import("./fill/FormPreview"));

// XenForms: routes mounted under /internal by main.tsx. The editor is a layout with one child page per tab, so the
// header stays on screen while a tab loads. The public fill page is /f/:token, outside /internal (main.tsx).
export const xenformsRoutes = (
  <>
    <Route path="xenforms" element={<FormsList />} />
    <Route path="xenforms/:id/preview" element={<FormPreview />} />
    <Route path="xenforms/:id" element={<FormEditor />}>
      <Route index element={<QuestionsTab />} />
      <Route path="responses" element={<ResponsesTab />} />
      <Route path="settings" element={<SettingsTab />} />
    </Route>
  </>
);
