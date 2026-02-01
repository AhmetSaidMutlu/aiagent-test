import { ChatOllama } from "@langchain/ollama";
import { StateGraph, START, END, Annotation } from "@langchain/langgraph";
import { createClient } from "@/lib/supabase/server";

// Types
interface Customer {
  id: string;
  name: string;
  email: string;
  company: string | null;
  status: string;
  created_at: string;
}

interface Billing {
  id: string;
  customer_id: string;
  amount: number;
  description: string;
  status: string;
  due_date: string;
  created_at: string;
}

// Define the state for the workflow
const WorkflowState = Annotation.Root({
  customerName: Annotation<string>,
  customer: Annotation<Customer | null>,
  billings: Annotation<Billing[]>,
  analysis: Annotation<string>,
  offer: Annotation<string>,
  error: Annotation<string | null>,
});

type WorkflowStateType = typeof WorkflowState.State;

// Create the Ollama model instance
function createModel() {
  console.log("🔥 OLLAMA BASE URL:", process.env.OLLAMA_BASE_URL);

  return new ChatOllama({
    model: "mistral",
    baseUrl: process.env.OLLAMA_BASE_URL || "http://localhost:11434",
    temperature: 0.7,
  });
}

// Step 1: Find the customer from Supabase
async function findCustomer(
  state: WorkflowStateType,
): Promise<Partial<WorkflowStateType>> {
  const supabase = await createClient();

  const { data: customers, error } = await supabase
    .from("customers")
    .select("*")
    .ilike("name", `%${state.customerName}%`)
    .limit(1);

  if (error || !customers || customers.length === 0) {
    // Get available customers for error message
    const { data: allCustomers } = await supabase
      .from("customers")
      .select("name")
      .limit(10);

    const availableNames = allCustomers?.map((c) => c.name).join(", ") || "";

    return {
      customer: null,
      error: `Customer "${state.customerName}" not found. Available customers: ${availableNames}`,
    };
  }

  return { customer: customers[0] as Customer, error: null };
}

// Step 2: Fetch billings for the customer from Supabase
async function fetchBillings(
  state: WorkflowStateType,
): Promise<Partial<WorkflowStateType>> {
  if (!state.customer) {
    return { billings: [], error: state.error };
  }

  const supabase = await createClient();

  const { data: billings, error } = await supabase
    .from("billings")
    .select("*")
    .eq("customer_id", state.customer.id)
    .order("created_at", { ascending: false });

  if (error) {
    return { billings: [], error: error.message };
  }

  return { billings: (billings as Billing[]) || [] };
}

// Step 3: Analyze billing history using Mistral
async function analyzeBillings(
  state: WorkflowStateType,
): Promise<Partial<WorkflowStateType>> {
  if (!state.customer || state.billings.length === 0) {
    return { analysis: "No billing data available for analysis." };
  }

  const model = createModel();

  const billingSummary = state.billings
    .map(
      (b) =>
        `- ${new Date(b.due_date).toLocaleDateString()}: $${b.amount} - ${b.description} (${b.status})`,
    )
    .join("\n");

  const totalPaid = state.billings
    .filter((b) => b.status === "paid")
    .reduce((sum, b) => sum + b.amount, 0);

  const pendingAmount = state.billings
    .filter((b) => b.status === "pending" || b.status === "overdue")
    .reduce((sum, b) => sum + b.amount, 0);

  const prompt = `Analyze the following billing history for ${state.customer.name} from ${state.customer.company || "their company"}:

${billingSummary}

Summary:
- Total Paid: $${totalPaid}
- Pending/Overdue: $${pendingAmount}
- Number of transactions: ${state.billings.length}

Provide a brief analysis (2-3 sentences) of their payment patterns and customer value.`;

  try {
    const response = await model.invoke(prompt);
    return { analysis: response.content as string };
  } catch {
    return {
      analysis: `Based on the data: ${state.customer.name} has ${state.billings.length} invoices totaling $${totalPaid} paid, with $${pendingAmount} pending.`,
      error: "Ollama connection issue - using fallback analysis",
    };
  }
}

// Step 4: Generate a business offer using Mistral
async function generateOffer(
  state: WorkflowStateType,
): Promise<Partial<WorkflowStateType>> {
  if (!state.customer) {
    return {
      offer: state.error || "Unable to generate offer - customer not found.",
    };
  }

  const model = createModel();

  const totalSpent = state.billings
    .filter((b) => b.status === "paid")
    .reduce((sum, b) => sum + b.amount, 0);

  const prompt = `Based on this analysis:
${state.analysis}

Customer: ${state.customer.name}
Company: ${state.customer.company || "Unknown"}
Total Spent: $${totalSpent}

Generate a short, personalized business offer or recommendation (3-4 sentences) that would benefit this customer. Consider upselling, loyalty rewards, or addressing any payment issues.`;

  try {
    const response = await model.invoke(prompt);
    return { offer: response.content as string };
  } catch {
    // Fallback offer when Ollama is unavailable
    const tier =
      totalSpent > 5000 ? "premium" : totalSpent > 2000 ? "growth" : "starter";
    const fallbackOffer = generateFallbackOffer(
      state.customer,
      totalSpent,
      tier,
      state.billings,
    );
    return {
      offer: fallbackOffer,
      error: "Ollama unavailable - generated fallback offer",
    };
  }
}

function generateFallbackOffer(
  customer: Customer,
  totalSpent: number,
  tier: string,
  billings: Billing[],
): string {
  const hasOverdue = billings.some((b) => b.status === "overdue");

  if (hasOverdue) {
    return `We noticed ${customer.name} has an overdue invoice. We'd like to offer a 5% discount on their next payment if settled within 7 days, plus waive any late fees. This helps maintain their excellent track record with ${customer.company || "their company"}.`;
  }

  if (tier === "premium") {
    return `${customer.name} from ${customer.company || "their company"} is one of our valued premium customers with $${totalSpent.toLocaleString()} in total spending. We recommend offering an exclusive 15% discount on annual plan upgrades and priority support access.`;
  }

  if (tier === "growth") {
    return `${customer.name} shows strong growth potential with ${customer.company || "their company"}. Consider offering a trial of our Pro features for 30 days free, which could increase their monthly spend by 40% based on similar customer patterns.`;
  }

  return `${customer.name} is a newer customer from ${customer.company || "their company"}. We suggest a personalized onboarding call to understand their needs better and offer a 10% loyalty discount on their next invoice to encourage continued engagement.`;
}

// Conditional edge function
function shouldContinue(state: WorkflowStateType): string {
  if (state.error && !state.customer) {
    return END;
  }
  return "continue";
}

// Build the LangGraph workflow
export function createWorkflowGraph() {
  const workflow = new StateGraph(WorkflowState)
    .addNode("findCustomer", findCustomer)
    .addNode("fetchBillings", fetchBillings)
    .addNode("analyzeBillings", analyzeBillings)
    .addNode("generateOffer", generateOffer)
    .addEdge(START, "findCustomer")
    .addConditionalEdges("findCustomer", shouldContinue, {
      continue: "fetchBillings",
      [END]: END,
    })
    .addEdge("fetchBillings", "analyzeBillings")
    .addEdge("analyzeBillings", "generateOffer")
    .addEdge("generateOffer", END);

  return workflow.compile();
}

// Extract customer name from user message
export function extractCustomerName(message: string): string {
  // Common patterns for asking about customers
  const patterns = [
    /(?:offer|suggestion|recommend|analyze|check|look at|about|for)\s+(\w+(?:\s+\w+)?)/i,
    /(\w+(?:\s+\w+)?)'s?\s+(?:billing|invoice|data|account)/i,
    /customer\s+(?:named?\s+)?(\w+(?:\s+\w+)?)/i,
  ];

  for (const pattern of patterns) {
    const match = message.match(pattern);
    if (match) {
      return match[1].trim();
    }
  }

  // Fallback: look for common first names
  const commonNames = ["alice", "bob", "carol", "david", "john", "jane"];
  const lowerMessage = message.toLowerCase();
  for (const name of commonNames) {
    if (lowerMessage.includes(name)) {
      return name.charAt(0).toUpperCase() + name.slice(1);
    }
  }

  return "";
}
