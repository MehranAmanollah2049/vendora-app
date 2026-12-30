import type { StoryStyle } from "./story.model.js";

/** What a store says under a drawn story, by its style: the generator's and
 * the demo seed's (PRD §3.24: shown as written, in English). */
export const STYLE_CAPTIONS: Record<StoryStyle, string[]> = {
  spotlight: ["Ships within two days.", "In stock in every colour."],
  deal: ["Ends Sunday. Tap Shop for the deal.", "Our best price this month."],
  fresh: ["Just landed in our store.", "New this week."],
  pick: ["Our customers love this one.", "The one we recommend most."],
  few: ["Only a few left.", "Last ones in stock."],
};
