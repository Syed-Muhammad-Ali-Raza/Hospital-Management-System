import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Banknote, Check, CreditCard, Download, FileText, Plus, Receipt, Search, Trash2,
  TrendingUp, Wallet, XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { INVOICE_ITEM_TYPES, PAYMENT_METHODS } from '../lib/constants';
import { downloadBlob, formatCurrency, formatDate, formatDateTime, fullName, titleCase, todayInput } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import {
  Avatar, Badge, Button, ConfirmDialog, Field, Input, Modal, PageHeader, SearchInput,
  Select, StatCard, Tabs, Textarea,
} from '../components/ui';
import { DataTable, Pagination } from '../components/DataTable';

const emptyItem = { item_type: 'consultation', description: '', quantity: 1, unit_price: 0 };
const emptyInvoice = {
  patient_id: '', invoice_date: todayInput(), due_date: '', discount: 0, tax: 0,
  insurance_coverage: 0, notes: '', items: [{ ...emptyItem }],
};
const emptyPayment = { amount: '', method: 'cash', reference: '', notes: '' };

export default function Billing() {
  const [tab, setTab] = useState('invoices');
  const [invoices, setInvoices] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState(null);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('all');
  const [paymentFrom, setPaymentFrom] = useState('');
  const [paymentTo, setPaymentTo] = useState('');
  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentDebounced, setPaymentDebounced] = useState('');
  const [patients, setPatients] = useState([]);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [invoiceModal, setInvoiceModal] = useState(false);
  const [invoiceForm, setInvoiceForm] = useState(emptyInvoice);
  const [invoiceErrors, setInvoiceErrors] = useState({});
  const [paymentForm, setPaymentForm] = useState(emptyPayment);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cancelInvoice, setCancelInvoice] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const { can } = useAuth();

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => setPaymentDebounced(paymentSearch), 300);
    return () => clearTimeout(timer);
  }, [paymentSearch]);

  useEffect(() => { setPage(1); }, [debounced, status, from, to]);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q) {
      setSearch(q); setDebounced(q);
      const next = new URLSearchParams(searchParams); next.delete('search'); setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    api.get('/patients', { params: { limit: 500, status: 'active' } })
      .then((response) => setPatients(response.data.data))
      .catch(() => {});
  }, []);

  function loadInvoices() {
    setLoading(true);
    api.get('/billing/invoices', { params: { page, limit: 12, search: debounced, status, from: from || undefined, to: to || undefined } })
      .then((response) => {
        setInvoices(response.data.data);
        setPagination(response.data.pagination);
        setSummary(response.data.summary);
      })
      .catch((error) => toast.error(apiError(error, 'Unable to load invoices')))
      .finally(() => setLoading(false));
  }

  useEffect(() => { loadInvoices(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [page, debounced, status, from, to]);

  function loadPayments() {
    api.get('/billing/payments', { params: { method: paymentMethod, from: paymentFrom || undefined, to: paymentTo || undefined, search: paymentDebounced } })
      .then((response) => setPayments(response.data.data))
      .catch((error) => toast.error(apiError(error, 'Unable to load payments')));
  }

  useEffect(() => { if (tab === 'payments') loadPayments(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [tab, paymentMethod, paymentFrom, paymentTo, paymentDebounced]);

  async function openDetail(row) {
    setDetail(row);
    setDetailLoading(true);
    setPaymentForm(emptyPayment);
    try {
      const response = await api.get(`/billing/invoices/${row.id}`);
      setDetail(response.data.data);
      setPaymentForm({ ...emptyPayment, amount: Number(response.data.data.balance) > 0 ? Number(response.data.data.balance).toFixed(2) : '' });
    } catch (error) {
      toast.error(apiError(error, 'Unable to open invoice'));
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function refreshDetail(id) {
    try {
      const response = await api.get(`/billing/invoices/${id}`);
      setDetail(response.data.data);
    } catch {
      // Ignore refresh issues.
    }
  }

  function openInvoice() {
    setInvoiceForm({ ...emptyInvoice, invoice_date: todayInput(), items: [{ ...emptyItem }] });
    setInvoiceErrors({});
    setInvoiceModal(true);
  }

  function updateItem(index, field, value) {
    setInvoiceForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item),
    }));
  }

  async function submitInvoice(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!invoiceForm.patient_id) nextErrors.patient_id = 'Select a patient';
    if (!invoiceForm.items.length) nextErrors.items = 'Add at least one line item';
    if (invoiceForm.items.some((item) => !item.description.trim())) nextErrors.items = 'Every line needs a description';
    if (Object.keys(nextErrors).length) { setInvoiceErrors(nextErrors); return; }
    setSaving(true);
    try {
      const response = await api.post('/billing/invoices', {
        patient_id: Number(invoiceForm.patient_id),
        invoice_date: invoiceForm.invoice_date,
        due_date: invoiceForm.due_date || null,
        discount: Number(invoiceForm.discount) || 0,
        tax: Number(invoiceForm.tax) || 0,
        insurance_coverage: Number(invoiceForm.insurance_coverage) || 0,
        notes: invoiceForm.notes || null,
        items: invoiceForm.items.map((item) => ({
          item_type: item.item_type,
          description: item.description,
          quantity: Number(item.quantity) || 1,
          unit_price: Number(item.unit_price) || 0,
        })),
      });
      toast.success(`Invoice ${response.data.data.invoice_no || ''} created`.trim());
      setInvoiceModal(false);
      loadInvoices();
    } catch (error) {
      toast.error(apiError(error, 'Unable to create invoice'));
      const details = error.response?.data?.details;
      if (Array.isArray(details)) setInvoiceErrors(Object.fromEntries(details.map((item) => [item.field, item.message])));
    } finally {
      setSaving(false);
    }
  }

  async function submitPayment(event) {
    event.preventDefault();
    if (!detail) return;
    setPaymentSaving(true);
    try {
      const response = await api.post(`/billing/invoices/${detail.id}/payments`, {
        amount: Number(paymentForm.amount),
        method: paymentForm.method,
        reference: paymentForm.reference || null,
        notes: paymentForm.notes || null,
      });
      toast.success(`Payment recorded - receipt ${response.data.data.receipt_no}`);
      await refreshDetail(detail.id);
      setPaymentForm(emptyPayment);
      loadInvoices();
    } catch (error) {
      toast.error(apiError(error, 'Unable to record payment'));
    } finally {
      setPaymentSaving(false);
    }
  }

  async function cancelSelected() {
    if (!cancelInvoice) return;
    setCancelling(true);
    try {
      await api.patch(`/billing/invoices/${cancelInvoice.id}/cancel`);
      toast.success('Invoice cancelled');
      setCancelInvoice(null);
      setDetail(null);
      loadInvoices();
    } catch (error) {
      toast.error(apiError(error, 'Unable to cancel invoice'));
    } finally {
      setCancelling(false);
    }
  }

  async function downloadPdf(row) {
    try {
      const response = await api.get(`/billing/invoices/${row.id}/pdf`, { responseType: 'blob' });
      downloadBlob(response, `${row.invoice_no || 'invoice'}.pdf`);
    } catch (error) {
      toast.error(apiError(error, 'Unable to download invoice'));
    }
  }

  const totals = useMemo(() => ({
    subtotal: invoiceForm.items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unit_price) || 0), 0),
    get total() {
      const base = this.subtotal - (Number(invoiceForm.discount) || 0) + (Number(invoiceForm.tax) || 0);
      return Math.max(0, base - (Number(invoiceForm.insurance_coverage) || 0));
    },
  }), [invoiceForm]);

  const stats = useMemo(() => ({
    billed: Number(summary?.total_billed || 0),
    paid: Number(summary?.total_paid || 0),
    outstanding: Number(summary?.total_outstanding || 0),
  }), [summary]);

  const invoiceColumns = [
    { key: 'invoice_no', label: 'Invoice', render: (row) => <div><p className="mono text-[11px] font-bold text-slate-600">{row.invoice_no}</p><p className="mt-0.5 text-[10px] text-slate-400">{formatDate(row.invoice_date)}</p></div> },
    { key: 'patient', label: 'Patient', render: (row) => <div className="flex items-center gap-2.5"><Avatar first={row.patient_name?.split(' ')[0]} last={row.patient_name?.split(' ')[1]} size="xs" tone="rose" /><div><p className="font-bold text-slate-800">{row.patient_name}</p><p className="mono text-[10px] text-slate-400">{row.patient_code}</p></div></div> },
    { key: 'item_count', label: 'Lines', render: (row) => <Badge tone="slate">{row.item_count} item(s)</Badge> },
    { key: 'total', label: 'Total', align: 'right', render: (row) => <span className="font-semibold">{formatCurrency(row.total)}</span> },
    { key: 'paid_amount', label: 'Paid', align: 'right', render: (row) => <span className="text-emerald-600">{formatCurrency(row.paid_amount)}</span> },
    { key: 'balance', label: 'Balance', align: 'right', render: (row) => <span className={Number(row.balance) > 0 ? 'font-extrabold text-rose-600' : 'font-extrabold text-emerald-600'}>{formatCurrency(row.balance)}</span> },
    { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} dot /> },
    {
      key: 'actions', label: '', align: 'right', render: (row) => (
        <div className="flex justify-end gap-1">
          <button type="button" title="Open invoice" onClick={() => openDetail(row)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><FileText className="h-4 w-4" /></button>
          <button type="button" title="Download PDF" onClick={() => downloadPdf(row)} className="rounded-lg p-2 text-slate-400 hover:bg-sky-50 hover:text-sky-600"><Download className="h-4 w-4" /></button>
          {can('billing', 'edit') && row.paid_amount === 0 && row.status !== 'cancelled' ? (
            <button type="button" title="Cancel invoice" onClick={() => setCancelInvoice(row)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><XCircle className="h-4 w-4" /></button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Revenue cycle"
        title="Billing"
        description="Issue invoices, take payments and stay on top of outstanding balances with a clear audit trail."
        actions={can('billing', 'create') ? <Button variant="dark" icon={Plus} onClick={openInvoice}>New invoice</Button> : null}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Billed in view" value={formatCurrency(stats.billed)} icon={Receipt} tone="teal" footer={<span className="text-slate-400">matching current filters</span>} />
        <StatCard label="Collected in view" value={formatCurrency(stats.paid)} icon={Wallet} tone="teal" footer={<span className="text-slate-400">payments against these invoices</span>} />
        <StatCard label="Outstanding" value={formatCurrency(stats.outstanding)} icon={TrendingUp} tone="rose" footer={<span className="text-slate-400">still to collect</span>} />
        <StatCard label="Invoices" value={pagination?.total ?? ' - '} icon={FileText} tone="amber" footer={<span className="text-slate-400">matching current filters</span>} />
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          items={[{ value: 'invoices', label: 'Invoices', count: pagination?.total }, { value: 'payments', label: 'Payments', count: payments.length }]}
          value={tab}
          onChange={setTab}
        />
        {tab === 'invoices' ? (
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={search} onChange={setSearch} placeholder="Search invoice, patient or code…" className="w-full sm:w-64" />
            <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-10 w-[130px] text-xs">
              <option value="all">All statuses</option>
              <option value="unpaid">Unpaid</option>
              <option value="partial">Partial</option>
              <option value="paid">Paid</option>
              <option value="cancelled">Cancelled</option>
            </Select>
            <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="h-10 w-[145px]" title="From date" />
            <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="h-10 w-[145px]" title="To date" />
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={paymentSearch} onChange={setPaymentSearch} placeholder="Search receipt, invoice or patient…" className="w-full sm:w-64" />
            <Select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)} className="h-10 w-[130px] text-xs">
              <option value="all">All methods</option>
              {PAYMENT_METHODS.map((method) => <option key={method.value} value={method.value}>{method.label}</option>)}
            </Select>
            <Input type="date" value={paymentFrom} onChange={(event) => setPaymentFrom(event.target.value)} className="h-10 w-[145px]" title="From date" />
            <Input type="date" value={paymentTo} onChange={(event) => setPaymentTo(event.target.value)} className="h-10 w-[145px]" title="To date" />
          </div>
        )}
      </div>

      {tab === 'invoices' ? (
        <DataTable
          columns={invoiceColumns}
          rows={invoices}
          loading={loading}
          footer={<Pagination pagination={pagination} page={page} onPage={setPage} />}
          empty={{ title: 'No invoices in this view', description: 'Adjust the filters or create a new invoice to start billing.', action: can('billing', 'create') ? <Button size="sm" variant="dark" icon={Plus} onClick={openInvoice}>New invoice</Button> : null }}
        />
      ) : (
        <DataTable
          rows={payments}
          columns={[
            { key: 'receipt_no', label: 'Receipt', render: (row) => <span className="mono text-[11px] font-bold text-slate-600">{row.receipt_no}</span> },
            { key: 'paid_at', label: 'Date', render: (row) => <span className="text-xs font-semibold text-slate-600">{formatDateTime(row.paid_at)}</span> },
            { key: 'patient', label: 'Patient', render: (row) => <div><p className="font-bold text-slate-800">{row.patient_name}</p><p className="mono text-[10px] text-slate-400">{row.patient_code} - {row.invoice_no}</p></div> },
            { key: 'method', label: 'Method', render: (row) => <Badge tone="slate">{titleCase(row.method)}</Badge> },
            { key: 'reference', label: 'Reference', render: (row) => <span className="text-xs text-slate-500">{row.reference || ' - '}</span> },
            { key: 'received_by_name', label: 'Received by', render: (row) => <span className="text-xs text-slate-500">{row.received_by_name || ' - '}</span> },
            { key: 'amount', label: 'Amount', align: 'right', render: (row) => <span className="font-extrabold text-emerald-600">{formatCurrency(row.amount)}</span> },
          ]}
          empty={{ title: 'No payments recorded', description: 'Payments taken against invoices will appear here.' }}
        />
      )}

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Invoice ${detail.invoice_no}` : 'Invoice'}
        description={detail ? `${detail.patient_name} - ${detail.patient_code} - ${formatDate(detail.invoice_date)}` : ''}
        size="xl"
        footer={(
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-2">
              {detail ? <Button variant="outline" size="sm" icon={Download} onClick={() => downloadPdf(detail)}>Download PDF</Button> : null}
            </div>
            <Button variant="outline" onClick={() => setDetail(null)}>Close</Button>
          </div>
        )}
      >
        {detailLoading ? <p className="py-10 text-center text-sm text-slate-400">Loading invoice…</p> : detail ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-[#0f1a2e] p-5 text-white">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-blue-200/80">Invoice total</p>
                <p className="mt-1 text-3xl font-extrabold tracking-tight">{formatCurrency(detail.total)}</p>
                <p className="mt-1 text-[11px] text-white/50">Paid {formatCurrency(detail.paid_amount)} - Balance <span className="font-bold text-blue-300">{formatCurrency(detail.balance)}</span></p>
              </div>
              <div className="text-right">
                <Badge status={detail.status} className="!bg-white/10 !text-white !ring-white/20">{titleCase(detail.status)}</Badge>
                {detail.due_date ? <p className="mt-2 text-[11px] text-white/50">Due {formatDate(detail.due_date)}</p> : null}
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100 bg-slate-50/70"><th className="table-head">Description</th><th className="table-head">Type</th><th className="table-head text-right">Qty</th><th className="table-head text-right">Unit</th><th className="table-head text-right">Amount</th></tr></thead>
                <tbody>
                  {(detail.items || []).map((item) => (
                    <tr key={item.id} className="border-b border-slate-50 last:border-0">
                      <td className="table-cell font-semibold text-slate-800">{item.description}</td>
                      <td className="table-cell"><Badge tone="slate">{titleCase(item.item_type)}</Badge></td>
                      <td className="table-cell text-right">{Number(item.quantity)}</td>
                      <td className="table-cell text-right">{formatCurrency(item.unit_price)}</td>
                      <td className="table-cell text-right font-bold">{formatCurrency(item.amount ?? item.quantity * item.unit_price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 px-3 py-2.5"><p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Subtotal</p><p className="mt-0.5 text-sm font-bold text-slate-800">{formatCurrency(detail.subtotal)}</p></div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5"><p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Discount / tax</p><p className="mt-0.5 text-sm font-bold text-slate-800">{formatCurrency(detail.discount)} / {formatCurrency(detail.tax)}</p></div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5"><p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Insurance</p><p className="mt-0.5 text-sm font-bold text-slate-800">{formatCurrency(detail.insurance_coverage)}</p></div>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-700">Payment history</h3>
                {(detail.payments || []).length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-400">No payments recorded yet.</p> : (
                  <div className="space-y-1.5">
                    {detail.payments.map((payment) => (
                      <div key={payment.id} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2.5">
                        <div>
                          <p className="text-xs font-bold text-slate-700">{formatCurrency(payment.amount)} - {titleCase(payment.method)}</p>
                          <p className="text-[10px] text-slate-400">{payment.receipt_no} - {formatDateTime(payment.paid_at)}{payment.received_by_name ? ` - ${payment.received_by_name}` : ''}</p>
                        </div>
                        <Check className="h-4 w-4 text-emerald-500" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-700">Take a payment</h3>
                {Number(detail.balance) > 0 && detail.status !== 'cancelled' && can('billing', 'create') ? (
                  <form onSubmit={submitPayment} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/40 p-3.5">
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Amount" required><Input type="number" min="0.01" step="0.01" max={Number(detail.balance)} value={paymentForm.amount} onChange={(event) => setPaymentForm((current) => ({ ...current, amount: event.target.value }))} required /></Field>
                      <Field label="Method">
                        <Select value={paymentForm.method} onChange={(event) => setPaymentForm((current) => ({ ...current, method: event.target.value }))}>
                          {PAYMENT_METHODS.map((method) => <option key={method.value} value={method.value}>{method.label}</option>)}
                        </Select>
                      </Field>
                    </div>
                    <Field label="Reference"><Input value={paymentForm.reference} onChange={(event) => setPaymentForm((current) => ({ ...current, reference: event.target.value }))} placeholder="Card / cheque reference" /></Field>
                    <Field label="Notes"><Input value={paymentForm.notes} onChange={(event) => setPaymentForm((current) => ({ ...current, notes: event.target.value }))} /></Field>
                    <Button type="submit" variant="dark" className="w-full" loading={paymentSaving} icon={CreditCard}>Record payment</Button>
                  </form>
                ) : (
                  <p className="rounded-xl bg-emerald-50 p-4 text-xs font-semibold text-emerald-700">{detail.status === 'cancelled' ? 'This invoice has been cancelled.' : 'This invoice is fully settled.'}</p>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={invoiceModal}
        onClose={() => setInvoiceModal(false)}
        title="Create invoice"
        description="Add billable lines, then apply discounts, tax or insurance coverage."
        size="xl"
        footer={(
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-4 text-xs font-bold text-slate-500">
              <span>Subtotal <span className="text-slate-900">{formatCurrency(totals.subtotal)}</span></span>
              <span>Total <span className="text-base text-slate-900">{formatCurrency(totals.total)}</span></span>
            </div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setInvoiceModal(false)}>Cancel</Button><Button variant="dark" loading={saving} onClick={submitInvoice}>Create invoice</Button></div>
          </div>
        )}
      >
        <form onSubmit={submitInvoice} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Patient" required error={invoiceErrors.patient_id} className="sm:col-span-2">
              <Select value={invoiceForm.patient_id} onChange={(event) => setInvoiceForm((current) => ({ ...current, patient_id: event.target.value }))}>
                <option value="">Select an active patient…</option>
                {patients.map((patient) => <option key={patient.id} value={patient.id}>{fullName(patient)} - {patient.patient_code}</option>)}
              </Select>
            </Field>
            <Field label="Invoice date" required><Input type="date" value={invoiceForm.invoice_date} onChange={(event) => setInvoiceForm((current) => ({ ...current, invoice_date: event.target.value }))} /></Field>
            <Field label="Due date"><Input type="date" value={invoiceForm.due_date} onChange={(event) => setInvoiceForm((current) => ({ ...current, due_date: event.target.value }))} /></Field>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-700">Invoice items</h3>
              <Button size="xs" variant="outline" icon={Plus} onClick={() => setInvoiceForm((current) => ({ ...current, items: [...current.items, { ...emptyItem }] }))}>Add line</Button>
            </div>
            {invoiceErrors.items ? <p className="mb-2 text-xs font-semibold text-rose-600">{invoiceErrors.items}</p> : null}
            <div className="space-y-2">
              {invoiceForm.items.map((item, index) => (
                <div key={index} className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/40 p-2 sm:grid-cols-12">
                  <div className="sm:col-span-3"><Select value={item.item_type} onChange={(event) => updateItem(index, 'item_type', event.target.value)}>{INVOICE_ITEM_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</Select></div>
                  <Input className="sm:col-span-4" placeholder="Description" value={item.description} onChange={(event) => updateItem(index, 'description', event.target.value)} />
                  <Input className="sm:col-span-1" type="number" min="0.01" step="0.01" placeholder="Qty" value={item.quantity} onChange={(event) => updateItem(index, 'quantity', event.target.value)} />
                  <Input className="sm:col-span-2" type="number" min="0" step="0.01" placeholder="Unit price" value={item.unit_price} onChange={(event) => updateItem(index, 'unit_price', event.target.value)} />
                  <button type="button" onClick={() => setInvoiceForm((current) => ({ ...current, items: current.items.filter((_, itemIndex) => itemIndex !== index) }))} disabled={invoiceForm.items.length === 1} className="grid h-10 place-items-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 sm:col-span-2"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Discount"><Input type="number" min="0" step="0.01" value={invoiceForm.discount} onChange={(event) => setInvoiceForm((current) => ({ ...current, discount: event.target.value }))} /></Field>
            <Field label="Tax"><Input type="number" min="0" step="0.01" value={invoiceForm.tax} onChange={(event) => setInvoiceForm((current) => ({ ...current, tax: event.target.value }))} /></Field>
            <Field label="Insurance coverage"><Input type="number" min="0" step="0.01" value={invoiceForm.insurance_coverage} onChange={(event) => setInvoiceForm((current) => ({ ...current, insurance_coverage: event.target.value }))} /></Field>
          </div>
          <Field label="Notes"><Textarea rows={2} value={invoiceForm.notes} onChange={(event) => setInvoiceForm((current) => ({ ...current, notes: event.target.value }))} /></Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelInvoice)}
        onClose={() => setCancelInvoice(null)}
        onConfirm={cancelSelected}
        loading={cancelling}
        title="Cancel this invoice?"
        description={cancelInvoice ? `${cancelInvoice.invoice_no} - ${formatCurrency(cancelInvoice.total)}. Only unpaid invoices can be cancelled.` : ''}
        confirmLabel="Cancel invoice"
      />
    </div>
  );
}
