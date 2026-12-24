import type { SvgIconComponent } from "@mui/icons-material";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import AppsIcon from "@mui/icons-material/Apps";
import DynamicFeedIcon from "@mui/icons-material/DynamicFeed";
import LinkIcon from "@mui/icons-material/Link";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import SearchIcon from "@mui/icons-material/Search";
import TodayIcon from "@mui/icons-material/Today";
import type { WidgetRegion, WidgetSize, WidgetType } from "@shared/xenstart";

/** `home` is where the widget goes when it is switched on. */
export const WIDGETS: Record<
  WidgetType,
  { name: string; description: string; icon: SvgIconComponent; home: WidgetRegion }
> = {
  search: {
    name: "Search",
    description: "Search the web with the engine you choose.",
    icon: SearchIcon,
    home: "center",
  },
  links: { name: "Quick links", description: "Tiles for the sites you open most.", icon: LinkIcon, home: "center" },
  clock: { name: "Clock", description: "The time, and the date if you like.", icon: AccessTimeIcon, home: "top" },
  today: { name: "Today", description: "Routines due today, to mark as done.", icon: TodayIcon, home: "left" },
  pinned: { name: "Pinned apps", description: "The apps you pinned on Home.", icon: AppsIcon, home: "bottom" },
  attention: {
    name: "Needs attention",
    description: "What is waiting on you across your apps.",
    icon: NotificationsNoneIcon,
    home: "bottom",
  },
  activity: { name: "Activity", description: "What happened lately.", icon: DynamicFeedIcon, home: "bottom" },
};

export const regionNames: Record<WidgetRegion, string> = {
  top: "Top",
  center: "Center",
  left: "Left",
  right: "Right",
  bottom: "Bottom",
};

export const sizeLabels: Record<WidgetSize, string> = { small: "Small", medium: "Medium", large: "Large" };
