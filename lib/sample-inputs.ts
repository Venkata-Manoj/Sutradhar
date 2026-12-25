import type { PersonaId } from "./types";

export interface SampleInput {
  id: string;
  personaId: PersonaId;
  title: string;
  tag: string;
  language: string;
  text: string;
}

/**
 * Curated realistic test inputs covering all 5 personas so anyone can
 * manually exercise auto-routing, persona switching, and Sarvam's latest TTS model
 * with a single click or copy-paste.
 */
export const SAMPLE_INPUTS: SampleInput[] = [
  {
    id: "sample-debater",
    personaId: "socratic_debater",
    title: "Book Claim",
    tag: "Footnote Radio",
    language: "en-IN",
    text: "Chapter 4 — The Myth of Unlimited Willpower: Most productivity books insist that discipline is an infinite muscle you simply need to flex harder. Yet controlled studies of shift workers and students consistently show that decision quality collapses after sustained cognitive load, regardless of motivation. True reliability comes from redesigning defaults and removing friction, not from heroic self-control at 11 PM.",
  },
  {
    id: "sample-auditor",
    personaId: "fineprint_auditor",
    title: "Restaurant Bill",
    tag: "FinePrint Sniffer",
    language: "en-IN",
    text: "Bistro Courtyard, Indiranagar — Tax Invoice #BC-4419\nDate: 24 Dec 2026 | Table 7\n1x Masala Paneer Tikka .......... ₹420\n2x Butter Garlic Naan ........... ₹180\n1x Cold Coffee .................. ₹240\n1x Cold Coffee .................. ₹240\nSubtotal: ₹1,080\nService Charge (10% discretionary): ₹108\nPlatform Convenience Fee: ₹45\nCGST (2.5%): ₹30.83 | SGST (2.5%): ₹30.83\nTotal Payable: ₹1,294.66\nNote: Service charge is optional on request. No refunds after invoice settlement.",
  },
  {
    id: "sample-interrupt",
    personaId: "interrupt_coach",
    title: "Hinglish Rant",
    tag: "Micro-Interrupt",
    language: "en-IN",
    text: "Yaar kal subah se pakka project finish karunga soch raha hu, but abhi tak bas VS Code theme change kiya aur 40 minute Instagram reels dekh liye. Har baar lagta hai bas 10 min aur break le leta hu, phir raat ko guilt hota hai.",
  },
  {
    id: "sample-family",
    personaId: "family_bridge",
    title: "Elder Update",
    tag: "Grandma Dispatch",
    language: "hi-IN",
    text: "Quick update for dadi & papa: hackathon going super well, reached Bengaluru office safely, ate proper dal chawal for lunch, might come home next Sunday by afternoon train. Tell dadi to take her BP tablet on time.",
  },
  {
    id: "sample-speaking",
    personaId: "speaking_coach",
    title: "Shadowing Phrase",
    tag: "Shadowing Lab",
    language: "en-IN",
    text: "Help me sound more natural and polite in Hindi when asking a senior colleague to review my presentation before tomorrow's meeting. Right now I say: 'Sir kal meeting hai toh mera slides check kardo jaldi.'",
  },
];
