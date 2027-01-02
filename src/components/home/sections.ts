/** The homepage's sections from top to bottom, as the scroll rail names them. Each needs an element with this data-section. */
export const SECTIONS = ["Overview", "Inbox", "Status", "Change chain", "Reports", "Compare", "Product", "Rules", "Roles", "Get started"] as const;
export type SectionName = (typeof SECTIONS)[number];
