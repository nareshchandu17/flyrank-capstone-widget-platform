import { Calendar, Crown, Gift, Handshake, Mail, MessageSquare, Timer, Users } from "lucide-react";
import type { WidgetDraft } from "./types";

export interface WidgetTemplate {
  id: string;
  name: string;
  description: string;
  icon: typeof Mail;
  draft: WidgetDraft;
}

const baseDisplayOptions = {
  position: "bottom-right" as const,
  delaySeconds: 0,
  theme: "dark" as const,
  primaryColor: "#10b981",
  fontFamily: "system" as const,
  borderRadius: 10,
  shadow: "medium" as const,
  animation: "fade" as const,
};

export const blankTemplate: WidgetTemplate = {
  id: "blank",
  name: "Blank canvas",
  description: "Minimal single-field email capture with neutral tokens, ready for custom branding.",
  icon: Mail,
  draft: {
    type: "SIGNUP",
    title: "Subscribe",
    description: "Leave your email to stay updated.",
    buttonText: "Submit",
    fields: [{ name: "email", label: "Work email", type: "email", required: true }],
    displayOptions: {
      ...baseDisplayOptions,
      position: "inline",
      theme: "dark",
      primaryColor: "#f4f4f5",
      borderRadius: 8,
      shadow: "none",
    },
  },
};

export const widgetTemplates: WidgetTemplate[] = [
  {
    id: "newsletter",
    name: "Release notes newsletter",
    description: "Low-friction subscription bar tuned for engineering blogs, docs, and changelogs.",
    icon: Mail,
    draft: {
      type: "SIGNUP",
      title: "Monthly release notes",
      description: "Concise product updates and benchmarks. Unsubscribe anytime.",
      buttonText: "Subscribe",
      fields: [{ name: "email", label: "Email", type: "email", required: true }],
      displayOptions: {
        ...baseDisplayOptions,
        position: "bottom-right",
        theme: "dark",
        primaryColor: "#10b981",
        borderRadius: 10,
        shadow: "medium",
      },
    },
  },
  {
    id: "waitlist",
    name: "Product waitlist",
    description: "Pre-launch early-access capture with name and work email qualification.",
    icon: Users,
    draft: {
      type: "SIGNUP",
      title: "Request early access",
      description: "Rolling out invites weekly to teams shipping production web apps.",
      buttonText: "Join waitlist",
      fields: [
        { name: "email", label: "Work email", type: "email", required: true },
        { name: "name", label: "Name", type: "text", required: false },
      ],
      displayOptions: {
        ...baseDisplayOptions,
        position: "center",
        theme: "dark",
        primaryColor: "#10b981",
        fontFamily: "system",
        borderRadius: 12,
        shadow: "strong",
        animation: "slide-up",
      },
    },
  },
  {
    id: "contact",
    name: "Inline feedback collector",
    description: "Embeddable message box for bug reports, feature requests, and support triage.",
    icon: MessageSquare,
    draft: {
      type: "SIGNUP",
      title: "Send feedback",
      description: "Report an issue or suggest a feature directly to engineering.",
      buttonText: "Send note",
      fields: [
        { name: "email", label: "Email", type: "email", required: true },
        { name: "message", label: "Message", type: "textarea", required: true },
      ],
      displayOptions: {
        ...baseDisplayOptions,
        position: "inline",
        theme: "light",
        primaryColor: "#18181b",
        borderRadius: 8,
        shadow: "soft",
      },
    },
  },
  {
    id: "discount",
    name: "First-order offer CTA",
    description: "Direct conversion prompt delivering an instant welcome code via email.",
    icon: Gift,
    draft: {
      type: "CTA",
      title: "10% off your first plan",
      description: "Enter your email and we will send a single-use launch code.",
      buttonText: "Get code",
      fields: [{ name: "email", label: "Email", type: "email", required: true }],
      displayOptions: {
        ...baseDisplayOptions,
        position: "bottom-right",
        theme: "light",
        primaryColor: "#18181b",
        animation: "fade",
        borderRadius: 10,
        shadow: "medium",
      },
    },
  },
  {
    id: "exit-intent",
    name: "Delayed offer popover",
    description: "Subtle centered popover triggered after 8 seconds to recover bouncing visitors.",
    icon: Timer,
    draft: {
      type: "POPOVER",
      title: "Before you head out",
      description: "Grab the setup checklist and 15% off your first billing cycle.",
      buttonText: "Send checklist",
      fields: [{ name: "email", label: "Work email", type: "email", required: true }],
      displayOptions: {
        ...baseDisplayOptions,
        position: "center",
        delaySeconds: 8,
        theme: "dark",
        primaryColor: "#d97706",
        shadow: "strong",
        animation: "slide-up",
        borderRadius: 10,
      },
    },
  },
  {
    id: "rsvp",
    name: "Webinar & event RSVP",
    description: "Structured seat reservation capturing attendee name and calendar email.",
    icon: Calendar,
    draft: {
      type: "SIGNUP",
      title: "Reserve your seat",
      description: "Live architecture walkthrough this Thursday at 10:00 AM PT.",
      buttonText: "Confirm RSVP",
      fields: [
        { name: "name", label: "Full name", type: "text", required: true },
        { name: "email", label: "Work email", type: "email", required: true },
      ],
      displayOptions: {
        ...baseDisplayOptions,
        position: "bottom-left",
        theme: "light",
        primaryColor: "#18181b",
        fontFamily: "serif",
        borderRadius: 8,
        shadow: "medium",
      },
    },
  },
  {
    id: "referral",
    name: "Referral invite CTA",
    description: "Double-sided credit prompt designed for existing workspaces and advocates.",
    icon: Handshake,
    draft: {
      type: "CTA",
      title: "Share credit with a peer",
      description: "Invite a teammate. When they upgrade, both accounts receive $25.",
      buttonText: "Send invite",
      fields: [{ name: "email", label: "Teammate email", type: "email", required: true }],
      displayOptions: {
        ...baseDisplayOptions,
        position: "bottom-right",
        theme: "dark",
        primaryColor: "#10b981",
        fontFamily: "system",
        borderRadius: 10,
        shadow: "medium",
        animation: "fade",
      },
    },
  },
  {
    id: "vip-access",
    name: "Private beta invitation",
    description: "High-contrast obsidian modal built for curated design-partner onboarding.",
    icon: Crown,
    draft: {
      type: "POPOVER",
      title: "Private beta access",
      description: "Reserved for invited teams testing the v2 analytics engine.",
      buttonText: "Claim invite",
      fields: [
        { name: "name", label: "Full name", type: "text", required: true },
        { name: "email", label: "Work email", type: "email", required: true },
      ],
      displayOptions: {
        ...baseDisplayOptions,
        position: "center",
        theme: "dark",
        primaryColor: "#d97706",
        fontFamily: "serif",
        borderRadius: 10,
        shadow: "strong",
        animation: "slide-up",
      },
    },
  },
];
