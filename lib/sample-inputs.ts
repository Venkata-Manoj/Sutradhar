import type { PersonaId } from "./types";

export interface SampleInput {
  id: string;
  personaId: PersonaId;
  title: string;
  subtitle: string;
  kind?: "plaque" | "book";
  sourceCredit?: string;
  coverAccent?: string;
  /** Consistent character/place spellings per language id for precaching. */
  nameSpellings?: Record<string, string>;
  text: string;
  defaultQuery: string;
  suggestedFollowUp: string;
}

/**
 * Demo presets for the adaptive cultural/exhibit visual guide and Book Page bookshelf.
 * Public-domain Indian passages are explicitly credited by source.
 */
export const SAMPLE_INPUTS: SampleInput[] = [
  {
    id: "sample-exhibit",
    personaId: "expert_guide",
    title: "Temple Lamp Plaque",
    subtitle: "Acharya",
    kind: "plaque",
    coverAccent: "#4250d5",
    text: "Gallery 3, Bronze Lamp (Deepa), Catalog #GM-214. Plaque text: 'Tall standing oil lamp with multi-tiered wick trays and lotus-bud finial. Acquired 1968. Exact foundry and casting date remain unconfirmed in the museum ledger.'",
    defaultQuery: "Explain what this exhibit plaque tells us, and what remains uncertain.",
    suggestedFollowUp: "Explain the same thing more simply in Telugu.",
  },
  {
    id: "sample-stepwell",
    personaId: "simple_explainer",
    title: "Stepwell Sign",
    subtitle: "Mitra",
    kind: "plaque",
    coverAccent: "#496d21",
    text: "Visitor Notice, Historic Stepwell (Baoli): Descending carved stone galleries collect seasonal rainwater to cool the lower pavilions by several degrees during peak summer. Visitors are asked to remain on marked steps and avoid touching carved sandstone faces.",
    defaultQuery: "Explain how this stepwell works in simple words.",
    suggestedFollowUp: "Tell me about this like a story in Hindi.",
  },
  {
    id: "sample-manuscript",
    personaId: "storyteller",
    title: "Malabar Trade Folio",
    subtitle: "Kathakaar",
    kind: "plaque",
    coverAccent: "#a5460f",
    text: "Folio Note, Trade Routes Map Card: 'Coastal spice and cotton routes connected Malabar ports with inland guild towns. Merchants recorded weights, monsoon timings, and harbour dues in compact ledgers. Original manuscript margins show repair marks from archival conservation.'",
    defaultQuery: "Bring this trade-route card to life as a short story without inventing dates.",
    suggestedFollowUp: "Now give me the precise expert summary in Tamil.",
  },
  {
    id: "sample-tagore",
    personaId: "expert_guide",
    title: "Gitanjali 35",
    subtitle: "Tagore · 1912",
    kind: "book",
    sourceCredit: "Rabindranath Tagore, Gitanjali #35 (public domain, 1912)",
    coverAccent: "#2B3A8C",
    text: "Where the mind is without fear and the head is held high; Where knowledge is free; Where the world has not been broken up into fragments by narrow domestic walls; Where words come out from the depth of truth; Where tireless striving stretches its arms towards perfection; Where the clear stream of reason has not lost its way into the dreary desert sand of dead habit; Where the mind is led forward by thee into ever-widening thought and action; Into that heaven of freedom, my Father, let my country awake.",
    defaultQuery: "Explain the imagery and main idea of this poem.",
    suggestedFollowUp: "Explain this simply for a young reader.",
  },
  {
    id: "sample-panchatantra",
    personaId: "storyteller",
    title: "The Lion & the Rabbit",
    subtitle: "Panchatantra",
    kind: "book",
    sourceCredit: "Panchatantra, traditional fable (public domain)",
    coverAccent: "#a5460f",
    nameSpellings: {
      "en-IN": "Use exact name: Bhasuraka.",
      "hi-IN": "हमेशा यही नाम और वर्तनी लिखें: भसुरक (Bhasuraka)। कोई दूसरा रूप न लिखें।",
      "te-IN": "ఎల్లప్పుడూ ఇదే పేరు, ఇదే స్పెల్లింగ్ రాయండి: భసురక (Bhasuraka). బిసూర్క వంటి వేరే స్పెల్లింగ్ వాడకండి.",
    },
    text: "A fierce lion named Bhasuraka hunted many animals in the forest every day. The animals agreed to send one creature daily so the rest could live without terror. When a clever rabbit's turn came, he walked slowly and arrived late. He told the angry lion that another lion had stopped him on the path. Furious, Bhasuraka demanded to see this rival. The rabbit led him to a deep stone well and pointed into the water. Seeing his own reflection, the lion roared and leaped in to fight, freeing the forest from his tyranny. Wisdom defeats blind strength.",
    defaultQuery: "Tell me this Panchatantra story and what lesson it teaches.",
    suggestedFollowUp: "Quiz me on who did what.",
  },
  {
    id: "sample-premchand",
    personaId: "simple_explainer",
    title: "Idgah",
    subtitle: "Premchand · excerpt",
    kind: "book",
    sourceCredit: "Munshi Premchand, Idgah (1933, public domain in India)",
    coverAccent: "#496d21",
    nameSpellings: {
      "en-IN": "Use exact names: Hamid, Ameena.",
      "hi-IN": "हमेशा यही नाम और वर्तनी लिखें: हामिद (Hamid), अमीना (Ameena)। कभी भी 'हमिद' न लिखें।",
      "te-IN": "ఎల్లప్పుడూ ఇదే పేర్లు వాడండి: హమీద్ (Hamid), అమీనా (Ameena).",
    },
    text: "On the morning of Eid, young Hamid walks to the fair with three paise in his pocket while his grandmother Ameena stays home baking rotis. The other boys buy clay toys, sweets, and rides on the wooden merry-go-round. Hamid remembers that Ameena burns her fingers every time she takes hot rotis off the iron pan because she has no tongs. At the hardware stall he bargains politely and spends his three paise on a pair of iron chimta (tongs). When he returns home, Ameena scolds him at first for buying iron instead of food, then bursts into tears of pride and love when she learns he thought of her burnt fingers.",
    defaultQuery: "Explain why Hamid bought iron tongs instead of sweets or toys.",
    suggestedFollowUp: "Tell this story back with Kathakaar.",
  },
];

export const SAMPLE_INPUTS_BY_ID: Record<string, SampleInput> = SAMPLE_INPUTS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, SampleInput>
);

/**
 * Resolves the prompt used by "Compare the 3 styles":
 * 1. Explicit current question (always supersedes sample defaults and prior turns)
 * 2. Active sample's default query (hits the pre-cached trio with 0 API calls)
 * 3. Source-specific prompt (book-first wording, never stale exhibit/plaque fallback in book mode)
 */
export function resolveCompareQuery(params: {
  currentQuestion?: string;
  activeSampleId?: string | null;
  guideMode?: "plaque" | "book";
  hasVisualContext?: boolean;
  sourceType?: "text" | "image" | "pdf";
}): { query: string; usesSampleDefault: boolean } {
  const trimmed = (params.currentQuestion || "").trim();
  if (trimmed) {
    const sampleMeta = params.activeSampleId
      ? SAMPLE_INPUTS_BY_ID[params.activeSampleId]
      : undefined;
    const matchesDefault = Boolean(
      sampleMeta &&
        trimmed.toLowerCase() === sampleMeta.defaultQuery.trim().toLowerCase()
    );
    return { query: trimmed, usesSampleDefault: matchesDefault };
  }

  if (params.activeSampleId && params.activeSampleId in SAMPLE_INPUTS_BY_ID) {
    return {
      query: SAMPLE_INPUTS_BY_ID[params.activeSampleId].defaultQuery,
      usesSampleDefault: true,
    };
  }

  if (params.hasVisualContext) {
    if (params.guideMode === "book") {
      return { query: "Explain the main idea of this page.", usesSampleDefault: false };
    }
    return {
      query:
        params.sourceType === "text"
          ? "Explain this text."
          : "Explain what is in this uploaded item.",
      usesSampleDefault: false,
    };
  }

  return { query: "", usesSampleDefault: false };
}
