import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();

  const { data: billings, error } = await supabase
    .from("billings")
    .select(
      `
      *,
      customers (
        id,
        name,
        email,
        company
      )
    `
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Transform to match expected format
  const transformedBillings = billings.map((billing) => ({
    ...billing,
    customer_name: billing.customers?.name || "Unknown",
    customer_email: billing.customers?.email || "",
  }));

  return NextResponse.json(transformedBillings);
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const body = await request.json();

  const { data: billing, error } = await supabase
    .from("billings")
    .insert({
      customer_id: body.customer_id,
      amount: body.amount,
      description: body.description,
      status: body.status || "pending",
      due_date: body.due_date,
    })
    .select(
      `
      *,
      customers (
        id,
        name,
        email,
        company
      )
    `
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ...billing,
    customer_name: billing.customers?.name || "Unknown",
    customer_email: billing.customers?.email || "",
  });
}
