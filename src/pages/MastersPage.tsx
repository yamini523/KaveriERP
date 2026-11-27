import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Package, Plus } from 'lucide-react';
import { apiClient, extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBanner, TableLoadingState } from '../components/DataTableStates';
import { formatCustomerType, formatItemType, formatRole, formatUomCategory } from '../utils/formatters';
import type { Customer, GSTTaxSlab, PaginatedResponse, PriceListEntry, Product, Supplier, UnitOfMeasure, User } from '../types/erp';

type MasterTab = 'products' | 'customers' | 'suppliers' | 'prices' | 'gst' | 'uoms' | 'users';

const productSchema = z.object({
  sku: z.string().min(2),
  name: z.string().min(2),
  item_type: z.enum(['RAW_MATERIAL', 'PACKAGING', 'FINISHED_GOOD']),
  pack_size: z.string().optional().default(''),
  uom: z.coerce.number().int().positive(),
  gst_slab: z.coerce.number().int().optional().nullable(),
  selling_price: z.coerce.number().min(0).default(0),
  standard_cost: z.coerce.number().min(0).default(0),
  reorder_level: z.coerce.number().min(0).default(0),
});

const customerSchema = z.object({
  code: z.string().min(2),
  name: z.string().min(2),
  customer_type: z.enum(['RETAILER', 'DISTRIBUTOR']),
  gstin: z.string().optional().default(''),
  state: z.string().min(2),
  city: z.string().optional().default(''),
});

const supplierSchema = z.object({
  code: z.string().min(2),
  name: z.string().min(2),
  gstin: z.string().optional().default(''),
  state: z.string().min(2),
  city: z.string().optional().default(''),
});

const priceSchema = z.object({
  product: z.coerce.number().int().positive(),
  customer_type: z.enum(['ALL', 'RETAILER', 'DISTRIBUTOR']),
  unit_price: z.coerce.number().min(0),
  effective_from: z.string().min(8),
});

const gstSchema = z.object({
  name: z.string().min(2),
  hsn_code: z.string().min(4),
  rate_pct: z.coerce.number().min(0),
});

const uomSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(2),
  category: z.enum(['WEIGHT', 'VOLUME', 'COUNT']),
  base_unit_code: z.string().min(1),
  multiplier_to_base: z.coerce.number().positive(),
});

const userSchema = z.object({
  username: z.string().min(3),
  full_name: z.string().min(2),
  email: z.string().email().or(z.literal('')).default(''),
  role: z.enum(['SALESMAN', 'ADMIN', 'PRODUCTION_SUPERVISOR', 'OWNER']),
  password: z.string().min(6),
});

export function MastersPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<MasterTab>('products');
  const [showCreate, setShowCreate] = useState(false);
  const [formError, setFormError] = useState('');
  const isAdmin = user?.role === 'ADMIN';

  const { data: products, isLoading: loadingProducts, isError: errProd, error: prodError } = useQuery({
    queryKey: ['products'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<Product>>('/products/?page_size=100')).data.results,
  });
  const { data: uoms } = useQuery({
    queryKey: ['uoms'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<UnitOfMeasure>>('/products/uoms/?page_size=100')).data.results,
  });
  const { data: gstSlabs } = useQuery({
    queryKey: ['gst-slabs'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<GSTTaxSlab>>('/products/gst-slabs/?page_size=100')).data.results,
  });
  const { data: customers } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<Customer>>('/customers/?page_size=100')).data.results,
  });
  const { data: suppliers } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<Supplier>>('/suppliers/?page_size=100')).data.results,
  });
  const { data: priceLists } = useQuery({
    queryKey: ['price-lists'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<PriceListEntry>>('/products/price-lists/?page_size=100')).data.results,
  });

  const canViewUsers = user?.role === 'ADMIN' || user?.role === 'OWNER';
  const { data: usersList } = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await apiClient.get<PaginatedResponse<User>>('/accounts/users/?page_size=100')).data.results,
    enabled: canViewUsers,
  });

  const productForm = useForm({ resolver: zodResolver(productSchema), defaultValues: { item_type: 'FINISHED_GOOD', selling_price: 0, standard_cost: 0, reorder_level: 0 } });
  const customerForm = useForm({ resolver: zodResolver(customerSchema), defaultValues: { customer_type: 'RETAILER', state: 'Tamil Nadu' } });
  const supplierForm = useForm({ resolver: zodResolver(supplierSchema), defaultValues: { state: 'Tamil Nadu' } });
  const priceForm = useForm({ resolver: zodResolver(priceSchema), defaultValues: { customer_type: 'ALL', effective_from: new Date().toISOString().slice(0, 10) } });
  const gstForm = useForm({ resolver: zodResolver(gstSchema), defaultValues: { rate_pct: 5 } });
  const uomForm = useForm({ resolver: zodResolver(uomSchema), defaultValues: { category: 'WEIGHT', multiplier_to_base: 1 } });
  const userForm = useForm({ resolver: zodResolver(userSchema), defaultValues: { role: 'SALESMAN', email: '' } });

  const createMutation = useMutation({
    mutationFn: async (payload: { url: string; body: Record<string, unknown>; invalidate: string }) => {
      await apiClient.post(payload.url, payload.body);
      return payload.invalidate;
    },
    onSuccess: (key) => {
      qc.invalidateQueries({ queryKey: [key] });
      setShowCreate(false);
      setFormError('');
    },
    onError: (err) => setFormError(extractApiError(err)),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Master Data Registry</h2>
          <p className="text-sm text-slate-500">Products, raw & packaging materials, price lists, GST/HSN slabs, UOMs, customers, and suppliers</p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setShowCreate((p) => !p);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>
              Add{' '}
              {tab === 'products'
                ? 'Item'
                : tab === 'customers'
                  ? 'Customer'
                  : tab === 'suppliers'
                    ? 'Supplier'
                    : tab === 'prices'
                      ? 'Price Entry'
                      : tab === 'gst'
                        ? 'GST Slab'
                        : tab === 'uoms'
                          ? 'Unit (UOM)'
                          : 'User Account'}
            </span>
          </button>
        )}
      </div>

      {/* Segmented Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg w-fit">
        {(
          [
            ['products', 'Products & Materials'],
            ['customers', 'Customers'],
            ['suppliers', 'Suppliers'],
            ['prices', 'Price Lists'],
            ['gst', 'GST & HSN'],
            ['uoms', 'Units (UOM)'],
            ...(canViewUsers ? ([['users', 'Users & Roles']] as Array<[MasterTab, string]>) : []),
          ] as Array<[MasterTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setShowCreate(false);
              setFormError('');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {showCreate && isAdmin && (
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          {formError && <div className="mb-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded">{formError}</div>}
          {tab === 'products' && (
            <form
              onSubmit={productForm.handleSubmit((vals) =>
                createMutation.mutate({ url: '/products/', body: vals, invalidate: 'products' })
              )}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
            >
              <InputField label="SKU" register={productForm.register('sku')} placeholder="FG-LADDU-250G" />
              <InputField label="Name" register={productForm.register('name')} placeholder="Product / Material Name" />
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select {...productForm.register('item_type')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                  <option value="RAW_MATERIAL">Raw Material</option>
                  <option value="PACKAGING">Packaging Material</option>
                  <option value="FINISHED_GOOD">Finished Good</option>
                </select>
              </div>
              <InputField label="Pack Size" register={productForm.register('pack_size')} placeholder="200 g" />
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Base UOM</label>
                <select {...productForm.register('uom')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                  {(uoms || []).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">GST Slab</label>
                <select {...productForm.register('gst_slab')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                  <option value="">None</option>
                  {(gstSlabs || []).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.rate_pct}%)
                    </option>
                  ))}
                </select>
              </div>
              <InputField label="Selling Price (INR)" type="number" step="0.01" register={productForm.register('selling_price')} />
              <InputField label="Standard Cost (INR)" type="number" step="0.01" register={productForm.register('standard_cost')} />
              <InputField label="Reorder Level" type="number" step="0.001" register={productForm.register('reorder_level')} />
              <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md">
                  Save Item
                </button>
              </div>
            </form>
          )}

          {tab === 'customers' && (
            <form
              onSubmit={customerForm.handleSubmit((vals) =>
                createMutation.mutate({ url: '/customers/', body: vals, invalidate: 'customers' })
              )}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              <InputField label="Customer Code" register={customerForm.register('code')} placeholder="CUST-RET-02" />
              <InputField label="Name" register={customerForm.register('name')} placeholder="Customer Name" />
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                <select {...customerForm.register('customer_type')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                  <option value="RETAILER">Retailer</option>
                  <option value="DISTRIBUTOR">Distributor</option>
                </select>
              </div>
              <InputField label="State" register={customerForm.register('state')} placeholder="Tamil Nadu" />
              <InputField label="City" register={customerForm.register('city')} placeholder="Madurai" />
              <InputField label="GSTIN" register={customerForm.register('gstin')} placeholder="33AAB..." />
              <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md">
                  Save Customer
                </button>
              </div>
            </form>
          )}

          {tab === 'suppliers' && (
            <form
              onSubmit={supplierForm.handleSubmit((vals) =>
                createMutation.mutate({ url: '/suppliers/', body: vals, invalidate: 'suppliers' })
              )}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              <InputField label="Supplier Code" register={supplierForm.register('code')} placeholder="SUP-002" />
              <InputField label="Supplier Name" register={supplierForm.register('name')} placeholder="Supplier Name" />
              <InputField label="State" register={supplierForm.register('state')} placeholder="Tamil Nadu" />
              <InputField label="City" register={supplierForm.register('city')} placeholder="Erode" />
              <InputField label="GSTIN" register={supplierForm.register('gstin')} placeholder="33AAA..." />
              <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md">
                  Save Supplier
                </button>
              </div>
            </form>
          )}

          {tab === 'prices' && (
            <form
              onSubmit={priceForm.handleSubmit((vals) =>
                createMutation.mutate({ url: '/products/price-lists/', body: vals, invalidate: 'price-lists' })
              )}
              className="grid grid-cols-1 sm:grid-cols-4 gap-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Finished Product</label>
                <select {...priceForm.register('product')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                  {(products || []).filter((p) => p.item_type === 'FINISHED_GOOD').map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Customer Tier</label>
                <select {...priceForm.register('customer_type')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                  <option value="ALL">All Customers</option>
                  <option value="RETAILER">Retailer</option>
                  <option value="DISTRIBUTOR">Distributor</option>
                </select>
              </div>
              <InputField label="Unit Price (INR)" type="number" step="0.01" register={priceForm.register('unit_price')} />
              <InputField label="Effective From" type="date" register={priceForm.register('effective_from')} />
              <div className="sm:col-span-4 flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md">
                  Add Price Entry
                </button>
              </div>
            </form>
          )}

          {tab === 'gst' && (
            <form
              onSubmit={gstForm.handleSubmit((vals) =>
                createMutation.mutate({ url: '/products/gst-slabs/', body: vals, invalidate: 'gst-slabs' })
              )}
              className="grid grid-cols-1 sm:grid-cols-3 gap-4"
            >
              <InputField label="Slab Name" register={gstForm.register('name')} placeholder="GST 12% Sweets" />
              <InputField label="HSN Code" register={gstForm.register('hsn_code')} placeholder="21069099" />
              <InputField label="GST Rate (%)" type="number" step="0.01" register={gstForm.register('rate_pct')} />
              <div className="sm:col-span-3 flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md">
                  Save GST Slab
                </button>
              </div>
            </form>
          )}

          {tab === 'uoms' && (
            <form
              onSubmit={uomForm.handleSubmit((vals) =>
                createMutation.mutate({ url: '/products/uoms/', body: vals, invalidate: 'uoms' })
              )}
              className="grid grid-cols-1 sm:grid-cols-5 gap-4"
            >
              <InputField label="Code" register={uomForm.register('code')} placeholder="box" />
              <InputField label="Unit Name" register={uomForm.register('name')} placeholder="Box" />
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select {...uomForm.register('category')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                  <option value="WEIGHT">Weight</option>
                  <option value="VOLUME">Volume</option>
                  <option value="COUNT">Count</option>
                </select>
              </div>
              <InputField label="Base Unit Code" register={uomForm.register('base_unit_code')} placeholder="kg" />
              <InputField label="Multiplier to Base" type="number" step="0.000001" register={uomForm.register('multiplier_to_base')} />
              <div className="sm:col-span-5 flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md">
                  Save Unit
                </button>
              </div>
            </form>
          )}

          {tab === 'users' && (
            <form
              onSubmit={userForm.handleSubmit((vals) =>
                createMutation.mutate({ url: '/accounts/users/', body: { ...vals, is_active: true }, invalidate: 'users' })
              )}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4"
            >
              <InputField label="Username" register={userForm.register('username')} placeholder="salesman2" />
              <InputField label="Full Name" register={userForm.register('full_name')} placeholder="Karthik R" />
              <InputField label="Email" type="email" register={userForm.register('email')} placeholder="karthik@kaverifoods.in" />
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                <select {...userForm.register('role')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                  <option value="SALESMAN">Salesman</option>
                  <option value="PRODUCTION_SUPERVISOR">Production Supervisor</option>
                  <option value="ADMIN">Factory Admin</option>
                  <option value="OWNER">Owner / Accountant</option>
                </select>
              </div>
              <InputField label="Initial Password (min 6)" type="password" register={userForm.register('password')} />
              <div className="sm:col-span-2 lg:col-span-5 flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-md">
                  Create User
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {errProd && <ErrorBanner message={extractApiError(prodError)} />}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loadingProducts ? (
          <TableLoadingState />
        ) : tab === 'products' ? (
          (products || []).length === 0 ? (
            <EmptyState title="No products configured" description="Seed benchmark data or create products and raw materials." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium">Item</th>
                    <th className="px-4 py-3 text-left font-medium">Category</th>
                    <th className="px-4 py-3 text-left font-medium">UOM</th>
                    <th className="px-4 py-3 text-left font-medium">HSN / GST</th>
                    <th className="px-4 py-3 text-right font-medium">Stock On Hand</th>
                    <th className="px-4 py-3 text-right font-medium">Weighted Avg Cost</th>
                    <th className="px-4 py-3 text-right font-medium">Selling Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(products || []).map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {p.image_url ? (
                            <img
                              src={p.image_url}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                              <Package className="w-4 h-4" />
                            </div>
                          )}
                          <div>
                            <div className="font-medium text-slate-900">{p.name}</div>
                            <div className="text-xs text-slate-500">
                              <span className="font-mono">{p.sku}</span>
                              {p.pack_size ? ` · ${p.pack_size}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{formatItemType(p.item_type)}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">{p.uom_code}</td>
                      <td className="px-4 py-3 text-xs text-slate-600 font-mono">
                        {p.hsn_code ? `${p.hsn_code} · ${p.gst_rate_pct}%` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">{Number(p.stock_on_hand).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">₹{Number(p.weighted_avg_cost).toFixed(4)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {Number(p.selling_price) > 0 ? `₹${Number(p.selling_price).toFixed(2)}` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === 'customers' ? (
          <SimpleTable
            headers={['Code', 'Customer Name', 'Type', 'State', 'GSTIN', 'City']}
            rows={(customers || []).map((c) => [c.code, c.name, c.customer_type_display || formatCustomerType(c.customer_type), c.state, c.gstin || '—', c.city || '—'])}
          />
        ) : tab === 'suppliers' ? (
          <SimpleTable
            headers={['Code', 'Supplier Name', 'State', 'City', 'GSTIN']}
            rows={(suppliers || []).map((s) => [s.code, s.name, s.state, s.city || '—', s.gstin || '—'])}
          />
        ) : tab === 'prices' ? (
          <SimpleTable
            headers={['SKU', 'Product', 'Customer Tier', 'Unit Price (INR)', 'Effective From']}
            rows={(priceLists || []).map((pl) => [pl.product_sku, pl.product_name, formatCustomerType(pl.customer_type), `₹${Number(pl.unit_price).toFixed(2)}`, pl.effective_from])}
          />
        ) : tab === 'gst' ? (
          <SimpleTable
            headers={['Slab Name', 'HSN Code', 'GST Rate (%)']}
            rows={(gstSlabs || []).map((g) => [g.name, g.hsn_code, `${g.rate_pct}%`])}
          />
        ) : tab === 'uoms' ? (
          <SimpleTable
            headers={['Code', 'Unit Name', 'Category', 'Base Unit', 'Multiplier']}
            rows={(uoms || []).map((u) => [u.code, u.name, formatUomCategory(u.category), u.base_unit_code, u.multiplier_to_base])}
          />
        ) : (
          <SimpleTable
            headers={['Username', 'Full Name', 'Role', 'Email', 'Status']}
            rows={(usersList || []).map((u) => [u.username, u.full_name, u.role_display || formatRole(u.role), u.email || '—', u.is_active ? 'Active' : 'Inactive'])}
          />
        )}
      </div>
    </div>
  );
}

function InputField({ label, register, ...props }: any) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-700 mb-1">{label}</label>
      <input {...register} {...props} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-600" />
    </div>
  );
}

function SimpleTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  if (rows.length === 0) {
    return <EmptyState title="No records found" description="Add entries to populate this master table." />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
          <tr>
            {headers.map((h) => (
              <th key={h} className="px-4 py-3 text-left font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, idx) => (
            <tr key={idx} className="hover:bg-slate-50">
              {r.map((cell, ci) => (
                <td key={ci} className="px-4 py-3 text-slate-700 text-xs">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
