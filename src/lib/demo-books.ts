import alice from "@/assets/demo-books/11.json";
import treasure from "@/assets/demo-books/120.json";
import oz from "@/assets/demo-books/55.json";
import peter from "@/assets/demo-books/16.json";
import garden from "@/assets/demo-books/113.json";
import jungle from "@/assets/demo-books/236.json";
import aliceText from "@/assets/demo-books/11.txt?raw";
import treasureText from "@/assets/demo-books/120.txt?raw";
import ozText from "@/assets/demo-books/55.txt?raw";
import peterText from "@/assets/demo-books/16.txt?raw";
import gardenText from "@/assets/demo-books/113.txt?raw";
import jungleText from "@/assets/demo-books/236.txt?raw";
import type { GBook } from "./gutendex";

export const demoBooks = [alice, treasure, oz, peter, garden, jungle] as GBook[];
export const demoBookTexts: Record<number, string> = {
  11: aliceText,
  120: treasureText,
  55: ozText,
  16: peterText,
  113: gardenText,
  236: jungleText,
};
