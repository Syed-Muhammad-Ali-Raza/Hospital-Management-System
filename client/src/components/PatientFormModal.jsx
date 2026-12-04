import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { BLOOD_GROUPS, GENDERS } from '../lib/constants';
import { Button, Field, Input, Modal, Select, Textarea } from './ui';

const emptyForm = {
  first_name: '', last_name: '', date_of_birth: '', gender: '', blood_group: '', phone: '', email: '',
  address: '', city: '', state: '', postal_code: '', national_id: '', marital_status: '', occupation: '',
  emergency_name: '', emergency_relation: '', emergency_phone: '', allergies: '', medical_history: '', notes: '',
};

export default function PatientFormModal({ open, onClose, patient, onSaved }) {
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(patient ? { ...emptyForm, ...stripPatient(patient) } : emptyForm);
  }, [open, patient]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!form.first_name.trim()) nextErrors.first_name = 'First name is required';
    if (!form.last_name.trim()) nextErrors.last_name = 'Last name is required';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) nextErrors.email = 'Enter a valid email';
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }
    setSaving(true);
    try {
      const payload = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value === '' ? null : value]));
      const response = patient
        ? await api.put(`/patients/${patient.id}`, payload)
        : await api.post('/patients', payload);
      toast.success(patient ? 'Patient record updated' : `Patient ${response.data.data.patient_code} registered`);
      onSaved?.(response.data.data);
      onClose();
    } catch (error) {
      toast.error(apiError(error, 'Unable to save patient'));
      const details = error.response?.data?.details;
      if (Array.isArray(details)) setErrors(Object.fromEntries(details.map((detail) => [detail.field, detail.message])));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={patient ? 'Edit patient record' : 'Register a new patient'}
      description={patient ? `Updating ${patient.first_name} ${patient.last_name} - ${patient.patient_code}` : 'Create a patient file. A patient code is generated automatically.'}
      size="lg"
      footer={(
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="dark" loading={saving} onClick={handleSubmit}>{patient ? 'Save changes' : 'Register patient'}</Button>
        </div>
      )}
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        <FormSection title="Identity" description="Core demographics used across the patient file.">
          <Field label="First name" required error={errors.first_name}>
            <Input value={form.first_name} onChange={(event) => update('first_name', event.target.value)} placeholder="e.g. Amina" error={errors.first_name} />
          </Field>
          <Field label="Last name" required error={errors.last_name}>
            <Input value={form.last_name} onChange={(event) => update('last_name', event.target.value)} placeholder="e.g. Hassan" error={errors.last_name} />
          </Field>
          <Field label="Date of birth">
            <Input type="date" value={form.date_of_birth || ''} onChange={(event) => update('date_of_birth', event.target.value)} max={new Date().toISOString().slice(0, 10)} />
          </Field>
          <Field label="Gender">
            <Select value={form.gender || ''} onChange={(event) => update('gender', event.target.value)}>
              <option value="">Select gender</option>
              {GENDERS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          </Field>
          <Field label="Blood group">
            <Select value={form.blood_group || ''} onChange={(event) => update('blood_group', event.target.value)}>
              <option value="">Unknown</option>
              {BLOOD_GROUPS.map((group) => <option key={group} value={group}>{group}</option>)}
            </Select>
          </Field>
          <Field label="National ID">
            <Input value={form.national_id || ''} onChange={(event) => update('national_id', event.target.value)} placeholder="National or passport number" />
          </Field>
        </FormSection>

        <FormSection title="Contact" description="How the hospital reaches this patient.">
          <Field label="Phone">
            <Input value={form.phone || ''} onChange={(event) => update('phone', event.target.value)} placeholder="+1 555 010 0000" />
          </Field>
          <Field label="Email" error={errors.email}>
            <Input type="email" value={form.email || ''} onChange={(event) => update('email', event.target.value)} placeholder="patient@email.com" error={errors.email} />
          </Field>
          <Field label="Street address" className="sm:col-span-2">
            <Input value={form.address || ''} onChange={(event) => update('address', event.target.value)} placeholder="House, street, area" />
          </Field>
          <Field label="City">
            <Input value={form.city || ''} onChange={(event) => update('city', event.target.value)} />
          </Field>
          <Field label="State / province">
            <Input value={form.state || ''} onChange={(event) => update('state', event.target.value)} />
          </Field>
          <Field label="Postal code">
            <Input value={form.postal_code || ''} onChange={(event) => update('postal_code', event.target.value)} />
          </Field>
          <Field label="Occupation">
            <Input value={form.occupation || ''} onChange={(event) => update('occupation', event.target.value)} />
          </Field>
          <Field label="Marital status">
            <Select value={form.marital_status || ''} onChange={(event) => update('marital_status', event.target.value)}>
              <option value="">Select status</option>
              {['single', 'married', 'divorced', 'widowed', 'other'].map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
            </Select>
          </Field>
        </FormSection>

        <FormSection title="Emergency contact" description="Who should we call if needed?">
          <Field label="Full name">
            <Input value={form.emergency_name || ''} onChange={(event) => update('emergency_name', event.target.value)} />
          </Field>
          <Field label="Relationship">
            <Input value={form.emergency_relation || ''} onChange={(event) => update('emergency_relation', event.target.value)} placeholder="Spouse, parent…" />
          </Field>
          <Field label="Phone">
            <Input value={form.emergency_phone || ''} onChange={(event) => update('emergency_phone', event.target.value)} />
          </Field>
        </FormSection>

        <FormSection title="Clinical notes" description="Allergies and history are surfaced during prescribing.">
          <Field label="Known allergies" className="sm:col-span-2">
            <Textarea rows={2} value={form.allergies || ''} onChange={(event) => update('allergies', event.target.value)} placeholder="e.g. Penicillin, peanuts  -  or 'None known'" />
          </Field>
          <Field label="Medical history" className="sm:col-span-2">
            <Textarea rows={3} value={form.medical_history || ''} onChange={(event) => update('medical_history', event.target.value)} placeholder="Chronic conditions, past surgeries, family history…" />
          </Field>
          <Field label="Internal notes" className="sm:col-span-2">
            <Textarea rows={2} value={form.notes || ''} onChange={(event) => update('notes', event.target.value)} placeholder="Notes visible to clinical staff" />
          </Field>
        </FormSection>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

function FormSection({ title, description, children }) {
  return (
    <section>
      <div className="mb-3 border-b border-dashed border-slate-200 pb-2">
        <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-700">{title}</h3>
        {description ? <p className="mt-0.5 text-[11px] text-slate-400">{description}</p> : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function stripPatient(patient) {
  return Object.fromEntries(Object.keys(emptyForm).map((key) => [key, patient[key] ?? '']));
}
