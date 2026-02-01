export interface Customer {
  id: string;
  name: string;
  email: string;
  company: string | null;
  created_at: string;
}

export interface Billing {
  id: string;
  customer_id: string;
  amount: number;
  description: string;
  status: "paid" | "pending" | "overdue";
  due_date: string;
  created_at: string;
  // Joined fields
  customer_name?: string;
  customer_email?: string;
  customers?: {
    id: string;
    name: string;
    email: string;
    company: string | null;
  };
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}
