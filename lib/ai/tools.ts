import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

// Tool: Tüm müşterileri listele
export const listCustomersTool = tool(
  async () => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("customers")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      return `Hata: ${error.message}`;
    }

    if (!data || data.length === 0) {
      return "Veritabanında müşteri bulunamadı.";
    }

    const customerList = data
      .map(
        (c) =>
          `- ${c.name} (${c.email}) - Şirket: ${c.company || "Belirtilmemiş"} - ID: ${c.id}`,
      )
      .join("\n");

    return `Toplam ${data.length} müşteri bulundu:\n${customerList}`;
  },
  {
    name: "list_customers",
    description:
      "Veritabanındaki tüm müşterileri listeler. Müşteri isimlerini, emaillerini ve şirketlerini gösterir.",
  },
);

// Tool: Müşteri ara
export const searchCustomerTool = tool(
  async ({ query }) => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("customers")
      .select("*")
      .or(
        `name.ilike.%${query}%,email.ilike.%${query}%,company.ilike.%${query}%`,
      );

    if (error) {
      return `Hata: ${error.message}`;
    }

    if (!data || data.length === 0) {
      return `"${query}" ile eşleşen müşteri bulunamadı.`;
    }

    const results = data
      .map(
        (c) =>
          `- ${c.name} (${c.email}) - Şirket: ${c.company || "Belirtilmemiş"} - ID: ${c.id}`,
      )
      .join("\n");

    return `${data.length} müşteri bulundu:\n${results}`;
  },
  {
    name: "search_customer",
    description:
      "İsim, email veya şirket adına göre müşteri arar. Arama terimi büyük/küçük harf duyarsızdır.",
    schema: z.object({
      query: z
        .string()
        .describe("Aranacak müşteri ismi, email veya şirket adı"),
    }),
  },
);

// Tool: Müşteri detayı getir
export const getCustomerDetailsTool = tool(
  async ({ customerId }) => {
    const supabase = await createClient();

    const { data: customer, error: customerError } = await supabase
      .from("customers")
      .select("*")
      .eq("id", customerId)
      .single();

    if (customerError || !customer) {
      return `ID: ${customerId} olan müşteri bulunamadı.`;
    }

    const { data: billings } = await supabase
      .from("billings")
      .select("*")
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false });

    const totalPaid =
      billings
        ?.filter((b) => b.status === "paid")
        .reduce((sum, b) => sum + b.amount, 0) || 0;

    const pendingAmount =
      billings
        ?.filter((b) => b.status === "pending" || b.status === "overdue")
        .reduce((sum, b) => sum + b.amount, 0) || 0;

    let result = `Müşteri Detayları:\n`;
    result += `- İsim: ${customer.name}\n`;
    result += `- Email: ${customer.email}\n`;
    result += `- Şirket: ${customer.company || "Belirtilmemiş"}\n`;
    result += `- Kayıt Tarihi: ${new Date(customer.created_at).toLocaleDateString("tr-TR")}\n\n`;
    result += `Fatura Özeti:\n`;
    result += `- Toplam Fatura: ${billings?.length || 0}\n`;
    result += `- Ödenen Toplam: $${totalPaid.toLocaleString()}\n`;
    result += `- Bekleyen/Gecikmiş: $${pendingAmount.toLocaleString()}`;

    return result;
  },
  {
    name: "get_customer_details",
    description:
      "Belirli bir müşterinin detaylı bilgilerini ve fatura özetini getirir. Müşteri ID'si gereklidir.",
    schema: z.object({
      customerId: z.string().describe("Müşteri UUID'si"),
    }),
  },
);

// Tool: Yeni müşteri oluştur
export const createCustomerTool = tool(
  async ({ name, email, company }) => {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("customers")
      .insert({
        name,
        email,
        company: company || "",
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return `Hata: Bu email adresi (${email}) zaten kullanımda.`;
      }
      return `Müşteri oluşturulamadı: ${error.message}`;
    }

    return `Müşteri başarıyla oluşturuldu!\n- İsim: ${data.name}\n- Email: ${data.email}\n- Şirket: ${data.company || "Belirtilmemiş"}\n- ID: ${data.id}`;
  },
  {
    name: "create_customer",
    description:
      "Yeni bir müşteri oluşturur. İsim ve email zorunlu, şirket opsiyoneldir.",
    schema: z.object({
      name: z.string().describe("Müşteri adı"),
      email: z.string().email().describe("Müşteri email adresi"),
      company: z.string().optional().describe("Şirket adı (opsiyonel)"),
    }),
  },
);

// Tool: Müşteri sil
export const deleteCustomerTool = tool(
  async ({ customerId }) => {
    const supabase = await createClient();

    // Önce müşteriyi kontrol et
    const { data: customer, error: findError } = await supabase
      .from("customers")
      .select("name, email")
      .eq("id", customerId)
      .single();

    if (findError || !customer) {
      return `ID: ${customerId} olan müşteri bulunamadı.`;
    }

    // Müşteriyi sil (cascade ile faturaları da siler)
    const { error } = await supabase
      .from("customers")
      .delete()
      .eq("id", customerId);

    if (error) {
      return `Müşteri silinemedi: ${error.message}`;
    }

    return `Müşteri başarıyla silindi: ${customer.name} (${customer.email})`;
  },
  {
    name: "delete_customer",
    description:
      "Bir müşteriyi ve ilişkili tüm faturalarını siler. DİKKAT: Bu işlem geri alınamaz!",
    schema: z.object({
      customerId: z.string().describe("Silinecek müşterinin UUID'si"),
    }),
  },
);

// Tool: Müşteri güncelle
export const updateCustomerTool = tool(
  async ({ customerId, name, email, company }) => {
    const supabase = await createClient();

    const updates: Record<string, string> = {};
    if (name) updates.name = name;
    if (email) updates.email = email;
    if (company !== undefined) updates.company = company;

    if (Object.keys(updates).length === 0) {
      return "Güncellenecek alan belirtilmedi.";
    }

    const { data, error } = await supabase
      .from("customers")
      .update(updates)
      .eq("id", customerId)
      .select()
      .single();

    if (error) {
      return `Müşteri güncellenemedi: ${error.message}`;
    }

    if (!data) {
      return `ID: ${customerId} olan müşteri bulunamadı.`;
    }

    return `Müşteri güncellendi:\n- İsim: ${data.name}\n- Email: ${data.email}\n- Şirket: ${data.company || "Belirtilmemiş"}`;
  },
  {
    name: "update_customer",
    description:
      "Mevcut bir müşterinin bilgilerini günceller. Sadece değiştirilmek istenen alanları belirtin.",
    schema: z.object({
      customerId: z.string().describe("Güncellenecek müşterinin UUID'si"),
      name: z.string().optional().describe("Yeni isim (opsiyonel)"),
      email: z.string().email().optional().describe("Yeni email (opsiyonel)"),
      company: z.string().optional().describe("Yeni şirket adı (opsiyonel)"),
    }),
  },
);

// Tool: Faturaları listele
export const listBillingsTool = tool(
  async ({ customerId, status }) => {
    const supabase = await createClient();

    let query = supabase
      .from("billings")
      .select("*, customers(name)")
      .order("created_at", { ascending: false });

    if (customerId) {
      query = query.eq("customer_id", customerId);
    }

    if (status) {
      query = query.eq("status", status);
    }

    const { data, error } = await query.limit(20);

    if (error) {
      return `Hata: ${error.message}`;
    }

    if (!data || data.length === 0) {
      return "Fatura bulunamadı.";
    }

    const billingList = data
      .map((b) => {
        const customerName =
          (b.customers as { name: string } | null)?.name || "Bilinmiyor";
        const statusText =
          b.status === "paid"
            ? "Ödendi"
            : b.status === "pending"
              ? "Bekliyor"
              : "Gecikmiş";
        return `- $${b.amount} - ${b.description} (${statusText}) - Müşteri: ${customerName} - Vade: ${new Date(b.due_date).toLocaleDateString("tr-TR")} - ID: ${b.id}`;
      })
      .join("\n");

    return `${data.length} fatura bulundu:\n${billingList}`;
  },
  {
    name: "list_billings",
    description:
      "Faturaları listeler. Opsiyonel olarak müşteri ID'sine veya duruma göre filtrelenebilir.",
    schema: z.object({
      customerId: z
        .string()
        .optional()
        .describe(
          "Belirli bir müşterinin faturalarını getirmek için müşteri ID'si",
        ),
      status: z
        .enum(["paid", "pending", "overdue"])
        .optional()
        .describe("Fatura durumu filtresi: paid, pending veya overdue"),
    }),
  },
);

// Tool: Yeni fatura oluştur
export const createBillingTool = tool(
  async ({ customerId, amount, description, dueDate, status }) => {
    const supabase = await createClient();

    // Müşteriyi kontrol et
    const { data: customer, error: customerError } = await supabase
      .from("customers")
      .select("name")
      .eq("id", customerId)
      .single();

    if (customerError || !customer) {
      return `ID: ${customerId} olan müşteri bulunamadı. Lütfen geçerli bir müşteri ID'si kullanın.`;
    }

    const { data, error } = await supabase
      .from("billings")
      .insert({
        customer_id: customerId,
        amount,
        description,
        due_date: dueDate,
        status: status || "pending",
      })
      .select()
      .single();

    if (error) {
      return `Fatura oluşturulamadı: ${error.message}`;
    }

    const statusText =
      data.status === "paid"
        ? "Ödendi"
        : data.status === "pending"
          ? "Bekliyor"
          : "Gecikmiş";

    return `Fatura başarıyla oluşturuldu!\n- Müşteri: ${customer.name}\n- Tutar: $${data.amount}\n- Açıklama: ${data.description}\n- Durum: ${statusText}\n- Vade: ${new Date(data.due_date).toLocaleDateString("tr-TR")}\n- ID: ${data.id}`;
  },
  {
    name: "create_billing",
    description:
      "Bir müşteri için yeni fatura oluşturur. Müşteri ID'si, tutar, açıklama ve vade tarihi zorunludur.",
    schema: z.object({
      customerId: z
        .string()
        .describe("Faturanın ait olacağı müşterinin UUID'si"),
      amount: z.number().positive().describe("Fatura tutarı (USD)"),
      description: z.string().describe("Fatura açıklaması"),
      dueDate: z.string().describe("Vade tarihi (YYYY-MM-DD formatında)"),
      status: z
        .enum(["paid", "pending", "overdue"])
        .optional()
        .describe("Fatura durumu (varsayılan: pending)"),
    }),
  },
);

// Tool: Fatura güncelle
export const updateBillingTool = tool(
  async ({ billingId, amount, description, dueDate, status }) => {
    const supabase = await createClient();

    const updates: Record<string, string | number> = {};
    if (amount !== undefined) updates.amount = amount;
    if (description) updates.description = description;
    if (dueDate) updates.due_date = dueDate;
    if (status) updates.status = status;

    if (Object.keys(updates).length === 0) {
      return "Güncellenecek alan belirtilmedi.";
    }

    const { data, error } = await supabase
      .from("billings")
      .update(updates)
      .eq("id", billingId)
      .select()
      .single();

    if (error) {
      return `Fatura güncellenemedi: ${error.message}`;
    }

    if (!data) {
      return `ID: ${billingId} olan fatura bulunamadı.`;
    }

    const statusText =
      data.status === "paid"
        ? "Ödendi"
        : data.status === "pending"
          ? "Bekliyor"
          : "Gecikmiş";

    return `Fatura güncellendi:\n- Tutar: $${data.amount}\n- Açıklama: ${data.description}\n- Durum: ${statusText}\n- Vade: ${new Date(data.due_date).toLocaleDateString("tr-TR")}`;
  },
  {
    name: "update_billing",
    description:
      "Mevcut bir faturayı günceller. Tutar, açıklama, vade tarihi veya durum değiştirilebilir.",
    schema: z.object({
      billingId: z.string().describe("Güncellenecek faturanın UUID'si"),
      amount: z
        .number()
        .positive()
        .optional()
        .describe("Yeni tutar (opsiyonel)"),
      description: z.string().optional().describe("Yeni açıklama (opsiyonel)"),
      dueDate: z.string().optional().describe("Yeni vade tarihi (opsiyonel)"),
      status: z
        .enum(["paid", "pending", "overdue"])
        .optional()
        .describe("Yeni durum (opsiyonel)"),
    }),
  },
);

// Tool: Fatura sil
export const deleteBillingTool = tool(
  async ({ billingId }) => {
    const supabase = await createClient();

    const { data: billing, error: findError } = await supabase
      .from("billings")
      .select("description, amount")
      .eq("id", billingId)
      .single();

    if (findError || !billing) {
      return `ID: ${billingId} olan fatura bulunamadı.`;
    }

    const { error } = await supabase
      .from("billings")
      .delete()
      .eq("id", billingId);

    if (error) {
      return `Fatura silinemedi: ${error.message}`;
    }

    return `Fatura başarıyla silindi: ${billing.description} ($${billing.amount})`;
  },
  {
    name: "delete_billing",
    description: "Bir faturayı siler. DİKKAT: Bu işlem geri alınamaz!",
    schema: z.object({
      billingId: z.string().describe("Silinecek faturanın UUID'si"),
    }),
  },
);

// Tool: Özet istatistikler
export const getSummaryStatsTool = tool(
  async () => {
    const supabase = await createClient();

    const { data: customers } = await supabase.from("customers").select("id");
    const { data: billings } = await supabase
      .from("billings")
      .select("amount, status");

    const totalCustomers = customers?.length || 0;
    const totalBillings = billings?.length || 0;

    const totalRevenue =
      billings
        ?.filter((b) => b.status === "paid")
        .reduce((sum, b) => sum + b.amount, 0) || 0;

    const pendingRevenue =
      billings
        ?.filter((b) => b.status === "pending")
        .reduce((sum, b) => sum + b.amount, 0) || 0;

    const overdueRevenue =
      billings
        ?.filter((b) => b.status === "overdue")
        .reduce((sum, b) => sum + b.amount, 0) || 0;

    return `İş Özeti İstatistikleri:
- Toplam Müşteri: ${totalCustomers}
- Toplam Fatura: ${totalBillings}
- Toplam Gelir (Ödenen): $${totalRevenue.toLocaleString()}
- Bekleyen Ödemeler: $${pendingRevenue.toLocaleString()}
- Gecikmiş Ödemeler: $${overdueRevenue.toLocaleString()}`;
  },
  {
    name: "get_summary_stats",
    description:
      "İşletme özet istatistiklerini getirir: toplam müşteri, fatura sayısı, gelir ve bekleyen ödemeler.",
  },
);

// Tüm tool'ları export et
export const allTools = [
  listCustomersTool,
  searchCustomerTool,
  getCustomerDetailsTool,
  createCustomerTool,
  updateCustomerTool,
  deleteCustomerTool,
  listBillingsTool,
  createBillingTool,
  updateBillingTool,
  deleteBillingTool,
  getSummaryStatsTool,
];
