import { useEffect, useState } from 'react';
import type { Baby } from '../../types';
import { Avatar, Field, Segmented } from '../../components/Fields';
import { backend } from '../../data';
import { useApp, useNow } from '../../state/AppState';
import { babyAge, dateKey } from '../../lib/time';
import { cmToIn, gToLbOz, inToCm, lbOzToG } from '../../lib/units';
import { compressImage } from '../../lib/image';
import { BackLink } from '../more/MorePage';

type Form = {
  name: string; arrived: 'yes' | 'no'; birthDate: string; birthTime: string; dueDate: string;
  lb: string; oz: string; kg: string; length: string;
  pedName: string; pedPractice: string; pedPhone: string;
  allergies: string; medicalNotes: string; emergencyContacts: string; photo: string | null;
};

function toForm(b: Baby, units: 'us' | 'metric'): Form {
  const w = b.birthWeightG != null ? gToLbOz(b.birthWeightG) : null;
  return {
    name: b.name, arrived: b.birthDate ? 'yes' : 'no', birthDate: b.birthDate ?? dateKey(Date.now()), birthTime: b.birthTime ?? '', dueDate: b.dueDate ?? '',
    lb: w ? String(w.lb) : '', oz: w ? String(w.oz) : '', kg: b.birthWeightG != null ? String(b.birthWeightG / 1000) : '',
    length: b.birthLengthCm != null ? String(units === 'us' ? cmToIn(b.birthLengthCm) : b.birthLengthCm) : '',
    pedName: b.pediatrician.name, pedPractice: b.pediatrician.practice, pedPhone: b.pediatrician.phone,
    allergies: b.allergies, medicalNotes: b.medicalNotes, emergencyContacts: b.emergencyContacts, photo: b.photo,
  };
}

export function BabyProfilePage() {
  const { baby, family, prefs, fire, showToast } = useApp();
  const now = useNow(60_000);
  const [f, setF] = useState<Form | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { if (baby && !f) setF(toForm(baby, prefs.units)); }, [baby, f, prefs.units]);
  if (!baby || !family || !f) return null;
  const set = <K extends keyof Form>(k: K) => (v: Form[K]) => setF((p) => (p ? { ...p, [k]: v } : p));
  const age = babyAge(baby.birthDate, baby.dueDate, now);
  const us = prefs.units === 'us';

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    try { set('photo')(await compressImage(file, 320, 0.78)); } catch { setError('Couldn’t read that image.'); }
  }

  function save() {
    if (!f) return;
    if (!f.name.trim()) { setError('Name is required.'); return; }
    const weightG = us
      ? (f.lb || f.oz ? Math.round(lbOzToG(Number(f.lb) || 0, Number(f.oz) || 0)) : null)
      : (f.kg ? Math.round(Number(f.kg) * 1000) : null);
    const lengthCm = f.length ? Math.round((us ? inToCm(Number(f.length)) : Number(f.length)) * 10) / 10 : null;
    const next: Baby = {
      id: baby!.id, name: f.name.trim(),
      birthDate: f.arrived === 'yes' ? f.birthDate : null, birthTime: f.arrived === 'yes' && f.birthTime ? f.birthTime : null,
      dueDate: f.dueDate || null, birthWeightG: weightG, birthLengthCm: lengthCm, photo: f.photo,
      pediatrician: { name: f.pedName.trim(), practice: f.pedPractice.trim(), phone: f.pedPhone.trim() },
      allergies: f.allergies.trim(), medicalNotes: f.medicalNotes.trim(), emergencyContacts: f.emergencyContacts.trim(),
    };
    fire(backend.saveBaby(family!.id, next));
    setError('');
    showToast('Profile saved');
  }

  return (
    <div className="page">
      <BackLink />
      <header className="hero" style={{ alignItems: 'center' }}>
        <div><h1>{baby.name}</h1><p className="sub">{age?.label ?? 'Add a birth or due date'}</p></div>
        <label style={{ cursor: 'pointer' }} aria-label="Change photo">
          <Avatar name={f.name} photo={f.photo} size={84} />
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickPhoto(e.target.files?.[0])} />
        </label>
      </header>

      <section className="card card-pad form">
        <Field label="Name"><input className="input" value={f.name} onChange={(e) => set('name')(e.target.value)} /></Field>
        <Field label="Has your baby arrived?"><Segmented value={f.arrived} options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'Not yet' }]} onChange={set('arrived')} /></Field>
        {f.arrived === 'yes' ? (
          <div className="field-row">
            <Field label="Birth date"><input className="input" type="date" value={f.birthDate} onChange={(e) => set('birthDate')(e.target.value)} /></Field>
            <Field label="Birth time"><input className="input" type="time" value={f.birthTime} onChange={(e) => set('birthTime')(e.target.value)} /></Field>
          </div>
        ) : (
          <Field label="Due date" hint="Everything you add now carries over once your baby arrives."><input className="input" type="date" value={f.dueDate} onChange={(e) => set('dueDate')(e.target.value)} /></Field>
        )}
        {f.arrived === 'yes' && (
          <div className="field-row">
            {us ? (
              <Field label="Birth weight">
                <div className="input-unit">
                  <input className="input" type="number" inputMode="numeric" placeholder="lb" value={f.lb} onChange={(e) => set('lb')(e.target.value)} />
                  <input className="input" type="number" inputMode="decimal" placeholder="oz" value={f.oz} onChange={(e) => set('oz')(e.target.value)} />
                </div>
              </Field>
            ) : (
              <Field label="Birth weight (kg)"><input className="input" type="number" inputMode="decimal" step="0.01" value={f.kg} onChange={(e) => set('kg')(e.target.value)} /></Field>
            )}
            <Field label={`Birth length (${us ? 'in' : 'cm'})`}><input className="input" type="number" inputMode="decimal" step="0.1" value={f.length} onChange={(e) => set('length')(e.target.value)} /></Field>
          </div>
        )}
      </section>

      <section className="section">
        <h2>Pediatrician</h2>
        <div className="card card-pad form">
          <Field label="Doctor"><input className="input" value={f.pedName} onChange={(e) => set('pedName')(e.target.value)} /></Field>
          <div className="field-row">
            <Field label="Practice"><input className="input" value={f.pedPractice} onChange={(e) => set('pedPractice')(e.target.value)} /></Field>
            <Field label="Phone"><input className="input" type="tel" value={f.pedPhone} onChange={(e) => set('pedPhone')(e.target.value)} /></Field>
          </div>
          {f.pedPhone && <a className="btn btn-secondary" href={`tel:${f.pedPhone.replace(/[^\d+]/g, '')}`}>Call {f.pedName || 'pediatrician'}</a>}
        </div>
      </section>

      <section className="section">
        <h2>Health & emergency</h2>
        <div className="card card-pad form">
          <Field label="Allergies"><textarea className="input" value={f.allergies} onChange={(e) => set('allergies')(e.target.value)} placeholder="As entered by parents" /></Field>
          <Field label="Important medical information"><textarea className="input" value={f.medicalNotes} onChange={(e) => set('medicalNotes')(e.target.value)} /></Field>
          <Field label="Emergency contacts"><textarea className="input" value={f.emergencyContacts} onChange={(e) => set('emergencyContacts')(e.target.value)} placeholder="Name — relationship — phone" /></Field>
        </div>
      </section>

      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-lg btn-block" onClick={save}>Save profile</button>
    </div>
  );
}
