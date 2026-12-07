export const navigationByRole = {
  admin: {
    label: "Admin",
    workspace: "Platform operations",
    overview: {
      eyebrow: "PLATFORM WORKSPACE",
      headline: "A clearer view of every side of the table.",
      description:
        "SmartFund brings startup context and investor intent into one focused workspace. This foundation sets the stage for thoughtful platform operations.",
    },
    items: [
      {
        label: "Overview",
        path: "/admin",
        description:
          "A considered home for the people and profiles that make up SmartFund.",
      },
      {
        label: "Users",
        path: "/admin/users",
        description: "Review registered accounts and their current status.",
      },
      {
        label: "Startups",
        path: "/admin/startups",
        description: "Review startup profiles and their funding details.",
      },
      {
        label: "Investors",
        path: "/admin/investors",
        description:
          "Review investor profiles and their investment preferences.",
      },
    ],
  },
  startup: {
    label: "Startup",
    workspace: "Company workspace",
    overview: {
      eyebrow: "STARTUP WORKSPACE",
      headline: "Make the shape of your ambition clear.",
      description:
        "A focused space for company context, funding priorities, and the conversations that may follow.",
    },
    items: [
      {
        label: "Overview",
        path: "/startup",
        description:
          "A focused overview of your company profile and investor discovery.",
      },
      {
        label: "Your profile",
        path: "/startup/profile",
        description: "Create a profile for your startup and its funding context.",
      },
      {
        label: "Investor discovery",
        path: "/startup/investors",
        description:
          "Explore investor profiles that are available for startup discovery.",
      },
      {
        label: "Matches",
        path: "/startup/matches",
        description: "Review ranked investors and the evidence behind each match.",
      },
      {
        label: "Connections",
        path: "/startup/connections",
        description: "Manage incoming and outgoing startup-investor requests.",
      },
    ],
  },
  investor: {
    label: "Investor",
    workspace: "Investment workspace",
    overview: {
      eyebrow: "INVESTOR WORKSPACE",
      headline: "Bring intention to every investment search.",
      description:
        "A considered space for investment preferences, company discovery, and the context behind a potential fit.",
    },
    items: [
      {
        label: "Overview",
        path: "/investor",
        description:
          "A focused overview of your investment profile and startup discovery.",
      },
      {
        label: "Your profile",
        path: "/investor/profile",
        description:
          "Manage your investor profile, investment preferences, and discoverability.",
      },
      {
        label: "Startup discovery",
        path: "/investor/startups",
        description:
          "Explore startup profiles that are available for investor discovery.",
      },
      {
        label: "Matches",
        path: "/investor/matches",
        description: "Review ranked startups and the evidence behind each match.",
      },
      {
        label: "Connections",
        path: "/investor/connections",
        description: "Manage incoming and outgoing startup-investor requests.",
      },
    ],
  },
};

export function getRoleForPath(pathname) {
  const section = pathname.split("/")[1];
  return Object.hasOwn(navigationByRole, section) ? section : "admin";
}

export function getNavigationItem(role, pathname) {
  return (
    navigationByRole[role].items.find((item) => item.path === pathname) ??
    navigationByRole[role].items[0]
  );
}
