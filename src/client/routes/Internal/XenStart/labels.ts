import type { SvgIconComponent } from "@mui/icons-material";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import AppsIcon from "@mui/icons-material/Apps";
import DynamicFeedIcon from "@mui/icons-material/DynamicFeed";
import ExpandIcon from "@mui/icons-material/Expand";
import LinkIcon from "@mui/icons-material/Link";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import SearchIcon from "@mui/icons-material/Search";
import TodayIcon from "@mui/icons-material/Today";
import type { Widget, WidgetRegion, WidgetType } from "@shared/xenstart";

/** `home` is where the widget goes when it is added without choosing a place. */
export const WIDGETS: Record<
  WidgetType,
  { name: string; description: string; icon: SvgIconComponent; home: WidgetRegion }
> = {
  spacer: { name: "Spacer", description: "Empty space between widgets.", icon: ExpandIcon, home: "center" },
  clock: { name: "Clock", description: "Time and date, in any time zone.", icon: AccessTimeIcon, home: "top" },
  search: { name: "Search", description: "A web search box.", icon: SearchIcon, home: "center" },
  links: { name: "Quick links", description: "A group of sites to open.", icon: LinkIcon, home: "center" },
  today: { name: "Today", description: "Routines due today, to mark as done.", icon: TodayIcon, home: "left" },
  pinned: { name: "Pinned apps", description: "The apps you pinned on Home.", icon: AppsIcon, home: "bottom" },
  attention: {
    name: "Needs attention",
    description: "What is waiting on you across your apps.",
    icon: NotificationsNoneIcon,
    home: "right",
  },
  activity: { name: "Activity", description: "What happened lately.", icon: DynamicFeedIcon, home: "right" },
};

/** What tells this widget from others of its type: "Clock, Tokyo". */
export function widgetLabel(widget: Widget): string {
  const { name } = WIDGETS[widget.type];
  return "title" in widget && widget.title ? `${name}, ${widget.title}` : name;
}

export const regionNames: Record<WidgetRegion, string> = {
  top: "Top",
  center: "Center",
  left: "Left",
  right: "Right",
  bottom: "Bottom",
};

export const fontLabels = {
  inherit: "Same as the text",
  roboto: "Roboto",
  system: "This device's font",
  serif: "Serif",
  mono: "Monospace",
};
