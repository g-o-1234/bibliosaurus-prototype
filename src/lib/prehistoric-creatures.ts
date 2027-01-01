import coelophysisImg from "@/assets/creatures/coelophysis.webp";
import plateosaurusImg from "@/assets/creatures/plateosaurus.webp";
import herrerasaurusImg from "@/assets/creatures/herrerasaurus.webp";
import stegosaurusImg from "@/assets/creatures/stegosaurus.webp";
import diplodocusImg from "@/assets/creatures/diplodocus.webp";
import brachiosaurusImg from "@/assets/creatures/brachiosaurus.webp";
import allosaurusImg from "@/assets/creatures/allosaurus.webp";
import trexImg from "@/assets/creatures/tyrannosaurus-rex.webp";
import triceratopsImg from "@/assets/creatures/triceratops.webp";
import velociraptorImg from "@/assets/creatures/velociraptor.webp";
import parasaurolophusImg from "@/assets/creatures/parasaurolophus.webp";
import mosasaurusImg from "@/assets/creatures/mosasaurus.webp";
import plesiosaurusImg from "@/assets/creatures/plesiosaurus.webp";
import ichthyosaurusImg from "@/assets/creatures/ichthyosaurus.webp";
import pteranodonImg from "@/assets/creatures/pteranodon.webp";
import quetzalcoatlusImg from "@/assets/creatures/quetzalcoatlus.webp";
import dimorphodonImg from "@/assets/creatures/dimorphodon.webp";
import type { PrehistoricMapId } from "./prehistoric-maps";

export type PrehistoricCreature = {
  id: string;
  mapId: Exclude<PrehistoricMapId, "valley">;
  name: string;
  pronunciation: string;
  /** Strictly true ONLY for true dinosaurs — false for marine reptiles and pterosaurs. */
  isDinosaur: boolean;
  classification: string;
  period: string;
  diet: "Carnivore" | "Herbivore";
  dietDetail: string;
  habitat: string;
  approximateSize: string;
  facts: [string, string, string];
  illustration: string;
  illustrationAlt: string;
  /** Percentage coordinates on the map stage */
  mapX: number;
  mapY: number;
};

export const PREHISTORIC_CREATURES: PrehistoricCreature[] = [
  /* -------------------- Triassic Period (Early Dinosaurs) -------------------- */
  {
    id: "coelophysis",
    mapId: "triassic",
    name: "Coelophysis",
    pronunciation: "see-lo-FY-sis",
    isDinosaur: true,
    classification: "Early theropod dinosaur",
    period: "Late Triassic (about 216–201 million years ago)",
    diet: "Carnivore",
    dietDetail: "Small lizards, fish, insects, and other small animals",
    habitat: "Dry river canyons and seasonal floodplains of southwestern North America",
    approximateSize: "2.5–3 m (8–10 ft) long · about waist-high to an adult",
    facts: [
      "Its name means 'hollow form' because its slender bones were hollow like a bird's, keeping it light and quick.",
      "Hundreds of Coelophysis skeletons were found together at Ghost Ranch in New Mexico, showing they sometimes gathered in big groups.",
      "It ran fast on two back legs and used its long narrow snout and tiny curved teeth to catch slippery prey.",
    ],
    illustration: coelophysisImg,
    illustrationAlt: "Illustration of Coelophysis, a slender light-brown early bipedal dinosaur",
    mapX: 28,
    mapY: 54,
  },
  {
    id: "plateosaurus",
    mapId: "triassic",
    name: "Plateosaurus",
    pronunciation: "plat-ee-oh-SOR-us",
    isDinosaur: true,
    classification: "Early sauropodomorph dinosaur",
    period: "Late Triassic (about 214–204 million years ago)",
    diet: "Herbivore",
    dietDetail: "Ferns, cycads, horsetails, and conifer shoots",
    habitat: "Warm seasonal riverplains and conifer groves in central Europe",
    approximateSize: "6–8 m (20–26 ft) long · roughly the length of a city minibus",
    facts: [
      "Plateosaurus was one of the first truly large plant-eating dinosaurs and an early relative of later giant sauropods like Diplodocus.",
      "It had leaf-shaped teeth and strong thumb claws that probably helped strip tough branches and steady itself while feeding.",
      "Scientists think Plateosaurus grew faster when food was plentiful and more slowly during dry seasons.",
    ],
    illustration: plateosaurusImg,
    illustrationAlt:
      "Illustration of Plateosaurus, a sturdy rust-orange long-necked herbivorous dinosaur",
    mapX: 60,
    mapY: 42,
  },
  {
    id: "herrerasaurus",
    mapId: "triassic",
    name: "Herrerasaurus",
    pronunciation: "her-eh-rah-SOR-us",
    isDinosaur: true,
    classification: "Early dinosaur (carnivorous archosaur)",
    period: "Late Triassic (about 231 million years ago)",
    diet: "Carnivore",
    dietDetail: "Early plant-eating reptiles and small prey",
    habitat: "Volcanic valleys and wooded riverbanks in northwestern Argentina",
    approximateSize: "3–4 m (10–13 ft) long · about the length of a compact car",
    facts: [
      "Herrerasaurus lived in Argentina around 231 million years ago, making it one of the very earliest dinosaurs known to science.",
      "Its flexible lower jaw could slide slightly forward and backward to grip struggling prey tightly.",
      "Even though it had powerful jaws, it had to share its valley with giant crocodile-like predators that were bigger than early dinosaurs.",
    ],
    illustration: herrerasaurusImg,
    illustrationAlt: "Illustration of Herrerasaurus, a striped agile early bipedal dinosaur",
    mapX: 80,
    mapY: 62,
  },

  /* -------------------- Jurassic Period -------------------- */
  {
    id: "stegosaurus",
    mapId: "jurassic",
    name: "Stegosaurus",
    pronunciation: "steg-oh-SOR-us",
    isDinosaur: true,
    classification: "Armored dinosaur (thyreophoran)",
    period: "Late Jurassic (about 155–150 million years ago)",
    diet: "Herbivore",
    dietDetail: "Low-growing ferns, mosses, horsetails, and soft shrubs",
    habitat: "Conifer floodplains and lush fern meadows of western North America",
    approximateSize: "Up to 9 m (30 ft) long · about 4 m (13 ft) tall to the top of its plates",
    facts: [
      "Stegosaurus carried 17 bony plates along its back; scientists think they may have helped show off, recognize each other, or warm and cool its body.",
      "At the tip of its tail were four sharp bony spikes—often nicknamed a 'thagomizer'—used for defense against predators like Allosaurus.",
      "Even though its body weighed as much as a big SUV, its brain was roughly the size of a lime.",
    ],
    illustration: stegosaurusImg,
    illustrationAlt:
      "Illustration of Stegosaurus, an olive-green armored dinosaur with amber back plates and tail spikes",
    mapX: 22,
    mapY: 56,
  },
  {
    id: "diplodocus",
    mapId: "jurassic",
    name: "Diplodocus",
    pronunciation: "di-PLOD-oh-kus",
    isDinosaur: true,
    classification: "Sauropod dinosaur",
    period: "Late Jurassic (about 154–152 million years ago)",
    diet: "Herbivore",
    dietDetail: "Ferns, horsetails, and soft conifer needles",
    habitat: "Open river valleys and conifer plains in western North America",
    approximateSize: "24–27 m (80–90 ft) long · longer than two school buses parked end to end",
    facts: [
      "Diplodocus had peg-like teeth only at the front of its mouth, perfect for raking leaves and fern fronds off branches.",
      "Its extremely long tail tapered to a thin whip-like end that may have helped balance its neck or signal other herd members.",
      "Instead of chewing food, it swallowed plants whole and let its huge stomach digest them over time.",
    ],
    illustration: diplodocusImg,
    illustrationAlt:
      "Illustration of Diplodocus, a long slender slate-green sauropod with a whip-like tail",
    mapX: 74,
    mapY: 42,
  },
  {
    id: "brachiosaurus",
    mapId: "jurassic",
    name: "Brachiosaurus",
    pronunciation: "brak-ee-oh-SOR-us",
    isDinosaur: true,
    classification: "Sauropod dinosaur",
    period: "Late Jurassic (about 154–150 million years ago)",
    diet: "Herbivore",
    dietDetail: "High tree-top conifer needles, ginkgo leaves, and cycads",
    habitat: "Wooded river valleys and dense ancient forests of western North America",
    approximateSize: "18–22 m (60–72 ft) long · about 9–12 m (30–40 ft) tall",
    facts: [
      "Its name means 'arm lizard' because its front legs were longer than its back legs, sloping its back upward like a giraffe.",
      "That tall posture let Brachiosaurus munch leaves high in the conifer canopy that shorter plant-eaters couldn't reach.",
      "Its nostrils sat high on top of a rounded dome on its forehead, giving its skull a distinctive profile.",
    ],
    illustration: brachiosaurusImg,
    illustrationAlt:
      "Illustration of Brachiosaurus, a tall jade-green sauropod with a high upright neck",
    mapX: 35,
    mapY: 32,
  },
  {
    id: "allosaurus",
    mapId: "jurassic",
    name: "Allosaurus",
    pronunciation: "al-oh-SOR-us",
    isDinosaur: true,
    classification: "Theropod dinosaur",
    period: "Late Jurassic (about 155–145 million years ago)",
    diet: "Carnivore",
    dietDetail: "Plant-eating dinosaurs such as Stegosaurus and young sauropods",
    habitat: "River floodplains and open conifer woodlands of North America and Portugal",
    approximateSize: "8.5–9.7 m (28–32 ft) long · about 3 m (10 ft) tall at the hip",
    facts: [
      "Allosaurus was the top meat-eating predator of the Late Jurassic Morrison Formation, millions of years before Tyrannosaurus rex lived.",
      "Two small bony crests above its eyes probably shaded its gaze or helped it stand out to others of its kind.",
      "Its long curved claws on three-fingered hands helped hold prey while its serrated teeth tore off bites.",
    ],
    illustration: allosaurusImg,
    illustrationAlt:
      "Illustration of Allosaurus, a mossy-brown meat-eating dinosaur with small brow crests",
    mapX: 78,
    mapY: 66,
  },

  /* -------------------- Cretaceous Period -------------------- */
  {
    id: "tyrannosaurus-rex",
    mapId: "cretaceous",
    name: "Tyrannosaurus rex",
    pronunciation: "ty-RAN-oh-sor-us reks",
    isDinosaur: true,
    classification: "Theropod dinosaur",
    period: "Late Cretaceous (about 68–66 million years ago)",
    diet: "Carnivore",
    dietDetail: "Large plant-eating dinosaurs like Triceratops and duck-bills",
    habitat: "Forested floodplains and coastal valleys of western North America",
    approximateSize: "About 12 m (40 ft) long · nearly 4 m (13 ft) tall at the hip",
    facts: [
      "Tyrannosaurus rex had one of the strongest bites of any land animal that ever lived, powerful enough to crush thick bones.",
      "Its eyes faced forward rather than to the sides, giving it sharp depth perception to judge distances accurately.",
      "Even though its two-fingered arms looked tiny next to its body, each arm was strong enough to lift heavy loads.",
    ],
    illustration: trexImg,
    illustrationAlt:
      "Illustration of Tyrannosaurus rex, a powerful russet-and-olive meat-eating dinosaur",
    mapX: 72,
    mapY: 46,
  },
  {
    id: "triceratops",
    mapId: "cretaceous",
    name: "Triceratops",
    pronunciation: "try-SER-ah-tops",
    isDinosaur: true,
    classification: "Ceratopsian (horned) dinosaur",
    period: "Late Cretaceous (about 68–66 million years ago)",
    diet: "Herbivore",
    dietDetail: "Tough palms, ferns, low shrubs, and early flowering plants",
    habitat: "Open floodplains and coastal forests of western North America",
    approximateSize: "8–9 m (26–30 ft) long · about 3 m (10 ft) tall",
    facts: [
      "Its skull—including its massive solid bony neck frill—could grow more than 2 m (6.5 ft) long, nearly one-third of its entire body.",
      "It used a sharp parrot-like beak to snip tough plants and rows of shearing teeth to slice them up.",
      "Young Triceratops had small brow horns that curved backward before growing longer and curving forward as adults.",
    ],
    illustration: triceratopsImg,
    illustrationAlt:
      "Illustration of Triceratops, a teal-and-ochre horned dinosaur with a bony neck frill",
    mapX: 25,
    mapY: 60,
  },
  {
    id: "velociraptor",
    mapId: "cretaceous",
    name: "Velociraptor",
    pronunciation: "veh-loss-ih-RAP-tor",
    isDinosaur: true,
    classification: "Feathered dromaeosaurid theropod dinosaur",
    period: "Late Cretaceous (about 75–71 million years ago)",
    diet: "Carnivore",
    dietDetail: "Small dinosaurs, lizards, mammals, and eggs",
    habitat: "Arid sandy plains and scattered scrublands in ancient Mongolia",
    approximateSize: "1.8–2 m (6 ft) long · about 0.5 m (1.6 ft) tall at the hip (turkey-sized)",
    facts: [
      "Real Velociraptor was much smaller than in movies—about the size of a large turkey—and wore feathers on its arms, body, and tail.",
      "Bumps called 'quill knobs' on its arm bones prove it had long wing-like feathers, even though it was too heavy to fly.",
      "Each back foot had a large curved sickle claw used to pin down small prey.",
    ],
    illustration: velociraptorImg,
    illustrationAlt:
      "Illustration of Velociraptor, a small feathered rust-and-cream dinosaur with a feathered tail fan",
    mapX: 52,
    mapY: 34,
  },
  {
    id: "parasaurolophus",
    mapId: "cretaceous",
    name: "Parasaurolophus",
    pronunciation: "par-ah-sor-OL-oh-fus",
    isDinosaur: true,
    classification: "Hadrosaurid (duck-billed) dinosaur",
    period: "Late Cretaceous (about 76–73 million years ago)",
    diet: "Herbivore",
    dietDetail: "Conifer needles, leaves, twigs, and wetland plants",
    habitat: "River deltas, coastal wetlands, and open forests of western North America",
    approximateSize: "About 9.5 m (31 ft) long · 3–4 m (10–13 ft) tall",
    facts: [
      "Its long backward-curving head crest was hollow inside and connected straight to its nose passages.",
      "Scientists used CT scans to model how air traveled through the crest—suggesting it honked like a low brass trombone to communicate.",
      "It could walk on all four legs while grazing low plants or balance on its back legs when moving faster.",
    ],
    illustration: parasaurolophusImg,
    illustrationAlt:
      "Illustration of Parasaurolophus, a sage-and-amber duck-billed dinosaur with a curved head crest",
    mapX: 28,
    mapY: 36,
  },

  /* -------------------- Prehistoric Oceans (Marine Reptiles — NOT Dinosaurs) -------------------- */
  {
    id: "mosasaurus",
    mapId: "oceans",
    name: "Mosasaurus",
    pronunciation: "moh-zah-SOR-us",
    isDinosaur: false,
    classification: "Marine reptile (mosasaur lizard relative) · Not a dinosaur",
    period: "Late Cretaceous (about 70–66 million years ago)",
    diet: "Carnivore",
    dietDetail: "Fish, sea turtles, ammonites, sharks, and smaller marine reptiles",
    habitat: "Warm shallow coastal seas across ancient oceans worldwide",
    approximateSize: "12–15 m (40–50 ft) long · roughly the length of a city bus",
    facts: [
      "Mosasaurus was NOT a dinosaur—it was a giant swimming reptile closely related to modern monitor lizards and snakes.",
      "It breathed air at the surface like whales do today and had a second row of teeth on the roof of its mouth to keep slippery prey from escaping.",
      "Its crescent-shaped tail fluke pushed it swiftly through open water while four broad flippers steered.",
    ],
    illustration: mosasaurusImg,
    illustrationAlt:
      "Illustration of Mosasaurus, a giant deep-blue prehistoric marine reptile with paddle flippers",
    mapX: 52,
    mapY: 40,
  },
  {
    id: "plesiosaurus",
    mapId: "oceans",
    name: "Plesiosaurus",
    pronunciation: "plee-see-oh-SOR-us",
    isDinosaur: false,
    classification: "Marine reptile (plesiosaur) · Not a dinosaur",
    period: "Early Jurassic (about 200–175 million years ago)",
    diet: "Carnivore",
    dietDetail: "Small fish, squid-like belemnites, and soft sea creatures",
    habitat: "Shallow coastal seas and sheltered bays of ancient Europe",
    approximateSize: "About 3.5 m (11.5 ft) long · nearly as long as a small kayak",
    facts: [
      "Plesiosaurus was a marine reptile, NOT a dinosaur—it spent its life swimming in the sea rather than walking on land.",
      "It had four paddle-like flippers that moved in a steady figure-eight motion, helping it glide smoothly like an underwater glider.",
      "Its small head sat at the end of a long neck with interlocking needle-like teeth made for snatching darting fish.",
    ],
    illustration: plesiosaurusImg,
    illustrationAlt: "Illustration of Plesiosaurus, a graceful long-necked teal marine reptile",
    mapX: 72,
    mapY: 36,
  },
  {
    id: "ichthyosaurus",
    mapId: "oceans",
    name: "Ichthyosaurus",
    pronunciation: "ik-thee-oh-SOR-us",
    isDinosaur: false,
    classification: "Marine reptile (ichthyosaur) · Not a dinosaur",
    period: "Early Jurassic (about 201–194 million years ago)",
    diet: "Carnivore",
    dietDetail: "Fish, ammonites, and ancient squid relatives",
    habitat: "Open sunlit coastal seas of ancient Europe",
    approximateSize: "2–3.3 m (6.5–11 ft) long · roughly the size of a modern dolphin",
    facts: [
      "Even though it looked remarkably like a dolphin or shark, Ichthyosaurus was an air-breathing marine reptile—NOT a dinosaur or a fish.",
      "Its huge round eyes, protected by rings of tiny bones, helped it spot prey in dim deeper water.",
      "Fossils prove ichthyosaurs gave birth to live babies underwater instead of coming ashore to lay eggs.",
    ],
    illustration: ichthyosaurusImg,
    illustrationAlt:
      "Illustration of Ichthyosaurus, a streamlined dolphin-like slate-blue marine reptile",
    mapX: 25,
    mapY: 48,
  },

  /* -------------------- Prehistoric Skies (Pterosaurs — NOT Dinosaurs) -------------------- */
  {
    id: "pteranodon",
    mapId: "skies",
    name: "Pteranodon",
    pronunciation: "ter-AN-oh-don",
    isDinosaur: false,
    classification: "Pterosaur (flying reptile) · Not a dinosaur",
    period: "Late Cretaceous (about 86–84 million years ago)",
    diet: "Carnivore",
    dietDetail: "Mainly fish skimmed or snatched from the open sea",
    habitat: "Coastal cliffs and skies above the Western Interior Seaway in North America",
    approximateSize: "6–7 m (20–23 ft) wingspan · about as wide as a small airplane wing",
    facts: [
      "Pteranodon was a flying reptile called a pterosaur—a close cousin of dinosaurs, NOT a dinosaur itself.",
      "Its name means 'wing without tooth' because its long pointed beak had no teeth at all.",
      "Like modern albatrosses, it soared effortlessly for long distances on warm ocean winds rising off chalk cliffs.",
    ],
    illustration: pteranodonImg,
    illustrationAlt:
      "Illustration of Pteranodon, a slate-blue and ochre pterosaur with a sweeping backward head crest",
    mapX: 28,
    mapY: 32,
  },
  {
    id: "quetzalcoatlus",
    mapId: "skies",
    name: "Quetzalcoatlus",
    pronunciation: "kwet-sul-co-AT-lus",
    isDinosaur: false,
    classification: "Pterosaur (azhdarchid flying reptile) · Not a dinosaur",
    period: "Late Cretaceous (about 68–66 million years ago)",
    diet: "Carnivore",
    dietDetail:
      "Small dinosaurs, lizards, fish, and other small animals found while stalking inland",
    habitat: "Inland plains, riverbanks, and wide open skies of what is now Texas",
    approximateSize:
      "10–11 m (33–36 ft) wingspan · stood roughly as tall as a giraffe on the ground",
    facts: [
      "Quetzalcoatlus was one of the largest flying animals Earth has ever known—and it was a pterosaur, NOT a dinosaur.",
      "On the ground it folded its giant wings and walked efficiently on all fours, snapping up prey with its long beak like a giant stork.",
      "To take off, scientists think it pushed powerfully upward with its wing arms in a giant leap into the wind.",
    ],
    illustration: quetzalcoatlusImg,
    illustrationAlt:
      "Illustration of Quetzalcoatlus, a giant slender cream-and-sienna pterosaur soaring",
    mapX: 72,
    mapY: 26,
  },
  {
    id: "dimorphodon",
    mapId: "skies",
    name: "Dimorphodon",
    pronunciation: "dy-MOR-fo-don",
    isDinosaur: false,
    classification: "Early pterosaur (flying reptile) · Not a dinosaur",
    period: "Early Jurassic (about 195–190 million years ago)",
    diet: "Carnivore",
    dietDetail: "Insects, small lizards, and small coastal creatures",
    habitat: "Rocky coastal cliffs and seaside woodlands of southern England",
    approximateSize:
      "About 1.4 m (4.6 ft) wingspan · roughly the size of a large crow or small hawk",
    facts: [
      "Dimorphodon was an early pterosaur—NOT a dinosaur—named 'two-form tooth' for the two different tooth sizes inside its deep jaw.",
      "Its long bony tail ended in a small diamond-shaped vane that helped it steer through breezy coastal skies.",
      "With relatively short wings for its body, it probably flew in quick fluttering bursts between cliffs and trees.",
    ],
    illustration: dimorphodonImg,
    illustrationAlt:
      "Illustration of Dimorphodon, a compact rust-and-amber early pterosaur with a long tail vane",
    mapX: 66,
    mapY: 58,
  },
];

export function getCreaturesForMap(mapId: PrehistoricMapId): PrehistoricCreature[] {
  if (mapId === "valley") return [];
  return PREHISTORIC_CREATURES.filter((c) => c.mapId === mapId);
}

export function getCreatureById(id: string): PrehistoricCreature | undefined {
  return PREHISTORIC_CREATURES.find((c) => c.id === id);
}
