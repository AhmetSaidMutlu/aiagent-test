-- Create customers table
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  company TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create billings table
CREATE TABLE IF NOT EXISTS public.billings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  amount DECIMAL(10, 2) NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('paid', 'pending', 'overdue')),
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_billings_customer_id ON public.billings(customer_id);
CREATE INDEX IF NOT EXISTS idx_billings_status ON public.billings(status);
CREATE INDEX IF NOT EXISTS idx_customers_email ON public.customers(email);

-- Enable Row Level Security
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billings ENABLE ROW LEVEL SECURITY;

-- Create policies for public access (for demo purposes)
-- In production, you would tie these to auth.uid()
DROP POLICY IF EXISTS "Allow public read access on customers" ON public.customers;
CREATE POLICY "Allow public read access on customers" ON public.customers FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on customers" ON public.customers;
CREATE POLICY "Allow public insert on customers" ON public.customers FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on customers" ON public.customers;
CREATE POLICY "Allow public update on customers" ON public.customers FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Allow public delete on customers" ON public.customers;
CREATE POLICY "Allow public delete on customers" ON public.customers FOR DELETE USING (true);

DROP POLICY IF EXISTS "Allow public read access on billings" ON public.billings;
CREATE POLICY "Allow public read access on billings" ON public.billings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on billings" ON public.billings;
CREATE POLICY "Allow public insert on billings" ON public.billings FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on billings" ON public.billings;
CREATE POLICY "Allow public update on billings" ON public.billings FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Allow public delete on billings" ON public.billings;
CREATE POLICY "Allow public delete on billings" ON public.billings FOR DELETE USING (true);

-- Insert sample data
INSERT INTO public.customers (id, name, email, company, created_at) VALUES
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567801', 'Alice Johnson', 'alice@techcorp.com', 'TechCorp Inc.', '2024-01-15'),
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567802', 'Bob Smith', 'bob@designstudio.io', 'Design Studio', '2024-02-20'),
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567803', 'Carol Williams', 'carol@startupxyz.com', 'StartupXYZ', '2024-03-10'),
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567804', 'David Brown', 'david@enterprise.co', 'Enterprise Solutions', '2024-04-05')
ON CONFLICT (email) DO NOTHING;

INSERT INTO public.billings (customer_id, amount, description, status, date) VALUES
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567801', 2500.00, 'Monthly SaaS subscription - Pro Plan', 'paid', '2024-11-01'),
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567801', 2500.00, 'Monthly SaaS subscription - Pro Plan', 'paid', '2024-12-01'),
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567801', 5000.00, 'Custom integration development', 'paid', '2024-12-15'),
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567802', 1200.00, 'Monthly SaaS subscription - Starter Plan', 'paid', '2024-10-01'),
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567802', 1200.00, 'Monthly SaaS subscription - Starter Plan', 'paid', '2024-11-01'),
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567802', 1200.00, 'Monthly SaaS subscription - Starter Plan', 'pending', '2024-12-01'),
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567803', 800.00, 'Monthly SaaS subscription - Basic Plan', 'paid', '2024-09-01'),
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567803', 800.00, 'Monthly SaaS subscription - Basic Plan', 'overdue', '2024-10-01'),
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567804', 10000.00, 'Enterprise Plan - Annual', 'paid', '2024-01-01'),
  ('a1b2c3d4-e5f6-7890-abcd-ef1234567804', 3500.00, 'Additional user licenses', 'paid', '2024-06-15')
ON CONFLICT DO NOTHING;
