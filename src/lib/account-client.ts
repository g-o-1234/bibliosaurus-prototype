import { supabase } from "@/integrations/supabase/client";
import { DEMO_MODE } from "./demo-mode";
import { demoClient } from "./demo-store";

// The existing integration is untouched; only account-data consumers switch.
export const accountClient = DEMO_MODE ? (demoClient as unknown as typeof supabase) : supabase;
