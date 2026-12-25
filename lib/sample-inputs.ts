import type { PersonaId } from "./types";

export interface SampleInput {
  id: string;
  personaId: PersonaId;
  title: string;
  subtitle: string;
  text: string;
  defaultQuery: string;
  suggestedFollowUp: string;
}

/**
 * Demo presets for the adaptive cultural/exhibit visual guide.
 * Users can also upload any image/PDF (including tests/fixtures/*.jpeg|png).
 */
export const SAMPLE_INPUTS: SampleInput[] = [
  {
    id: "sample-exhibit",
    personaId: "expert_guide",
    title: "Museum Plaque",
    subtitle: "Expert Guide",
    text: "Gallery 3, Bronze Lamp (Deepa), Catalog #GM-214. Plaque text: 'Tall standing oil lamp with multi-tiered wick trays and lotus-bud finial. Acquired 1968. Exact foundry and casting date remain unconfirmed in the museum ledger.'",
    defaultQuery: "Explain what this exhibit plaque tells us, and what remains uncertain.",
    suggestedFollowUp: "Explain the same thing more simply in Telugu.",
  },
  {
    id: "sample-stepwell",
    personaId: "simple_explainer",
    title: "Stepwell Sign",
    subtitle: "Simple Explainer",
    text: "Visitor Notice, Historic Stepwell (Baoli): Descending carved stone galleries collect seasonal rainwater to cool the lower pavilions by several degrees during peak summer. Visitors are asked to remain on marked steps and avoid touching carved sandstone faces.",
    defaultQuery: "Explain how this stepwell works in simple words.",
    suggestedFollowUp: "Tell me about this like a story in Hindi.",
  },
  {
    id: "sample-manuscript",
    personaId: "storyteller",
    title: "Exhibition Card",
    subtitle: "Storyteller",
    text: "Folio Note, Trade Routes Map Card: 'Coastal spice and cotton routes connected Malabar ports with inland guild towns. Merchants recorded weights, monsoon timings, and harbour dues in compact ledgers. Original manuscript margins show repair marks from archival conservation.'",
    defaultQuery: "Bring this trade-route card to life as a short story without inventing dates.",
    suggestedFollowUp: "Now give me the precise expert summary in Tamil.",
  },
];

export const SAMPLE_INPUTS_BY_ID: Record<string, SampleInput> = SAMPLE_INPUTS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, SampleInput>
);
