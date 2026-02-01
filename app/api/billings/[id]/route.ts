import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: billing, error } = await supabase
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
    .eq("id", id)
    .single();

  if (error) {
    return NextResponse.json({ error: "Billing not found" }, { status: 404 });
  }

  return NextResponse.json({
    ...billing,
    customer_name: billing.customers?.name || "Unknown",
    customer_email: billing.customers?.email || "",
  });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();
  const body = await request.json();

  const { data: billing, error } = await supabase
    .from("billings")
    .update({
      customer_id: body.customer_id,
      amount: body.amount,
      description: body.description,
      status: body.status,
      due_date: body.due_date,
    })
    .eq("id", id)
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
    return NextResponse.json({ error: "Billing not found" }, { status: 404 });
  }

  return NextResponse.json({
    ...billing,
    customer_name: billing.customers?.name || "Unknown",
    customer_email: billing.customers?.email || "",
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();

  const { error } = await supabase.from("billings").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: "Billing not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
