"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Customer, Billing } from "@/lib/types";
import { Users, FileText, DollarSign, AlertCircle } from "lucide-react";
import useSWR from "swr";

const fetcher = (url: string) => fetch(url).then((res) => res.json());

export function DashboardContent() {
  const { data: customers = [] } = useSWR<Customer[]>("/api/customers", fetcher);
  const { data: billings = [] } = useSWR<Billing[]>("/api/billings", fetcher);

  const totalRevenue = billings
    .filter((b) => b.status === "paid")
    .reduce((sum, b) => sum + b.amount, 0);

  const pendingAmount = billings
    .filter((b) => b.status === "pending")
    .reduce((sum, b) => sum + b.amount, 0);

  const overdueCount = billings.filter((b) => b.status === "overdue").length;

  const stats = [
    {
      title: "Total Customers",
      value: customers.length,
      description: "Active accounts",
      icon: Users,
    },
    {
      title: "Total Invoices",
      value: billings.length,
      description: "All time",
      icon: FileText,
    },
    {
      title: "Revenue",
      value: `$${totalRevenue.toLocaleString()}`,
      description: "Paid invoices",
      icon: DollarSign,
    },
    {
      title: "Pending",
      value: `$${pendingAmount.toLocaleString()}`,
      description: `${overdueCount} overdue`,
      icon: AlertCircle,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          Dashboard
        </h2>
        <p className="text-muted-foreground">
          Welcome to your self-hosted AI workspace
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.title}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{stat.title}</CardTitle>
              <stat.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stat.value}</div>
              <p className="text-xs text-muted-foreground">{stat.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Customers</CardTitle>
            <CardDescription>Latest additions to your workspace</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {customers.slice(0, 4).map((customer) => (
                <div key={customer.id} className="flex items-center gap-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    {customer.name.charAt(0)}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium">{customer.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {customer.company || "No company"}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {new Date(customer.created_at).toLocaleDateString()}
                  </p>
                </div>
              ))}
              {customers.length === 0 && (
                <p className="text-sm text-muted-foreground">No customers yet</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>AI Workflow</CardTitle>
            <CardDescription>How the AI assistant works</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
                  1
                </div>
                <div>
                  <p className="text-sm font-medium">Find Customer</p>
                  <p className="text-xs text-muted-foreground">
                    Backend function locates customer by name
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
                  2
                </div>
                <div>
                  <p className="text-sm font-medium">Fetch Billings</p>
                  <p className="text-xs text-muted-foreground">
                    Backend retrieves billing history
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
                  3
                </div>
                <div>
                  <p className="text-sm font-medium">Analyze with Mistral</p>
                  <p className="text-xs text-muted-foreground">
                    Local AI analyzes the data
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
                  4
                </div>
                <div>
                  <p className="text-sm font-medium">Generate Offer</p>
                  <p className="text-xs text-muted-foreground">
                    AI creates personalized recommendation
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
