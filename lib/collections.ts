/**
 * Brand collection definitions for the server-rendered /collections/[slug]
 * landing pages. Each entry carries the crawlable editorial copy (intro) that
 * gives search engines real category content for brand queries.
 */

export interface CollectionDef {
    /** URL segment, e.g. "canon-powershot" -> /collections/canon-powershot */
    slug: string
    /** Display name, e.g. "Canon PowerShot" */
    name: string
    /**
     * Lowercase string matched against product.brand / product.name.
     * Empty string means "all cameras" (no brand filter).
     */
    brandQuery: string
    /** Hero image path from /public */
    heroImage: string
    /** One-sentence summary used for meta descriptions and cards */
    shortDescription: string
    /** 2-3 paragraphs of crawlable editorial copy, rendered server-side */
    intro: string[]
}

export const COLLECTIONS: CollectionDef[] = [
    {
        slug: "canon-powershot",
        name: "Canon PowerShot",
        brandQuery: "canon",
        heroImage: "/canon-powershot-a520-digital-camera-silver-compact.jpg",
        shortDescription:
            "Explore Canon PowerShot cameras, from pocket-sized Digital ELPH models to the chunkier A series.",
        intro: [
            "For a night out, the slim Digital ELPH slips into a jeans pocket. If you prefer a little more grip, take a look at the A series.",
            "Many A-series models let you adjust exposure by hand. Check the model details if you want to experiment with settings.",
            "Before choosing a PowerShot, check which batteries it takes and what comes with it.",
        ],
    },
    {
        slug: "sony-cyber-shot",
        name: "Sony Cyber-shot",
        brandQuery: "sony",
        heroImage: "/sony-cybershot-dsc-p200-silver-digital-camera-y2k.jpg",
        shortDescription:
            "Meet the Sony Cyber-shot family, including the slim T series and pocket-sized P and W models.",
        intro: [
            "A sliding lens cover gives the T series its distinctive look. For a more traditional compact shape, take a look at the P series.",
            "Many early Cyber-shots use a Sony Memory Stick or Memory Stick PRO Duo. Check which format your model takes.",
            "If you already own a card reader, make sure it supports the same format before you order.",
        ],
    },
    {
        slug: "nikon-coolpix",
        name: "Nikon Coolpix",
        brandQuery: "nikon",
        heroImage: "/nikon-coolpix-s500-silver-digital-camera-sleek.jpg",
        shortDescription:
            "Explore Nikon Coolpix cameras, including the slim S series from the mid-2000s.",
        intro: [
            "The Coolpix S series puts a Nikkor lens in a small metal body. It’s the kind of camera you can slip into a pocket on the way out.",
            "If you often shoot handheld, look for vibration reduction. The S500 is one example with this feature.",
            "Compare the listing photos and condition notes, especially if you’re choosing between two versions of the same camera.",
        ],
    },
    {
        slug: "fujifilm-finepix",
        name: "Fujifilm FinePix",
        brandQuery: "fujifilm",
        heroImage: "/fujifilm-finepix-z5fd-pink-digital-camera-cute-y2k.jpg",
        shortDescription:
            "Explore Fujifilm FinePix cameras, from colorful Z-series compacts to models with SuperCCD sensors.",
        intro: [
            "The pink Z5fd captures the playful side of the FinePix family, with a sliding lens cover and face detection.",
            "Many FinePix cameras from this era use a SuperCCD sensor. If that’s the look you’re after, check the exact model.",
            "Some FinePix models take xD-Picture Cards. Check which card you need and whether it comes with the camera.",
        ],
    },
    {
        slug: "olympus-digicams",
        name: "Olympus",
        brandQuery: "olympus",
        heroImage: "/olympus-fe-280-digital-camera-blue-metallic-compac.jpg",
        shortDescription:
            "Explore Olympus point-and-shoot cameras from the 2000s, including the compact Stylus line.",
        intro: [
            "Look closely at the Olympus compacts from this era and you’ll see bright metallic finishes and rounded edges.",
            "If you’ve come across the name mju, you may already know the Stylus line. Olympus used both names in different markets.",
            "Many models from this era use xD-Picture Cards. Check the listing or ask us which card fits before you buy.",
        ],
    },
    {
        slug: "y2k-digital-cameras",
        name: "Y2K Digital Cameras",
        brandQuery: "",
        heroImage: "/collection-of-vintage-cameras.jpg",
        shortDescription:
            "Compare vintage digital cameras from Canon, Sony, Nikon, Fujifilm and Olympus.",
        intro: [
            "Think about the photo you want to take. A flash-lit dinner with friends? A whole weekend away with one little camera in your pocket?",
            "Start with the size and controls, then compare the flash and zoom on the models you like.",
            "Check the condition notes and included accessories. If you already have a memory card, ask us whether it fits.",
        ],
    },
]

export function getCollection(slug: string): CollectionDef | undefined {
    return COLLECTIONS.find((c) => c.slug === slug)
}
