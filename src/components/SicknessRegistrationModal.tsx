'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import Image from 'next/image';
import { Activity, X, Camera, ShieldCheck, Mic, MicOff, Search, Bug, Loader2 } from 'lucide-react';
import { createClient } from '@/utils/supabase/client';
import { useVoiceRecognition } from '@/hooks/useVoiceRecognition';
import { normalizeImage } from '@/utils/image';

interface SicknessRegistrationModalProps {
 isOpen: boolean;
 onClose: () => void;
 allHives: any[];
 profile: any;
 onSuccess?: () => void;
 initialHiveId?: string;
 /** 'mattilsyn' (default) sender til Mattilsynet med nabovarsel. 'internal' lagres kun internt. */
 mode?: 'mattilsyn' | 'internal';
 inspectionContext?: {
   temperament: string;
   status: string;
   notes: string;
   varroaCount?: string;
 };
 onSyncInspection?: (data: {
   temperament: string;
   status: string;
   notesAppend: string;
 }) => void;
}

import { submitSicknessReport } from '@/app/actions/sickness';
import { temperamentToBehavior } from '@/lib/sickness';

export default function SicknessRegistrationModal({ isOpen, onClose, allHives, profile, onSuccess, initialHiveId, mode = 'mattilsyn', inspectionContext, onSyncInspection }: SicknessRegistrationModalProps) {
 const supabase = createClient();
 const fileInputRef = useRef<HTMLInputElement>(null);
 
 const { isListening, toggleListening, isSupported } = useVoiceRecognition((text) => {
 setSicknessData(prev => ({
 ...prev,
 description: prev.description ? `${prev.description} ${text}` : text
 }));
 });

 const [sicknessData, setSicknessData] = useState({
 hiveId: '',
 varroaCount: '',
 behavior: 'Normal',
 diseaseType: 'Annet / Vet ikke',
 mortality: 'Lav',
 description: '',
 sharedWithMattilsynet: false
 });
 // Sporer om felter ble forhåndsutfylt fra inspeksjonen (én kilde til sannhet).
 // Hvis brukeren endrer dem, advares om at dette også endrer inspeksjonen.
 const [prefilledFromInspection, setPrefilledFromInspection] = useState<{ behavior: boolean; diseaseType: boolean }>({
   behavior: false,
   diseaseType: false,
 });
 const [sicknessImages, setSicknessImages] = useState<File[]>([]);
 const [previewUrls, setPreviewUrls] = useState<string[]>([]);
 const [previewError, setPreviewError] = useState<string | null>(null);
 const [uploading, setUploading] = useState(false);
 // Bildet hentet fra siste VarroaScan (laget allerede i inspection-images-bucketen,
 // så det trenger ikke lastes opp på nytt — URL-en brukes direkte).
 const [varroaImageUrl, setVarroaImageUrl] = useState<string | null>(null);
 // I mattilsyn-modus vises en bekreftelse før sending
 const [awaitingConfirm, setAwaitingConfirm] = useState(false);

 // Søkebar kubevelger
 const [hiveSearch, setHiveSearch] = useState('');
 const [showHiveDropdown, setShowHiveDropdown] = useState(false);
 const [varroaLoading, setVarroaLoading] = useState(false);

 const selectedHive = useMemo(
   () => allHives.find((h) => h.id === sicknessData.hiveId) || null,
   [allHives, sicknessData.hiveId]
 );

 const filteredHives = useMemo(() => {
   const q = hiveSearch.trim().toLowerCase();
   if (!q) return allHives;
   return allHives.filter((h) => {
     const num = String(h.hive_number || '').toLowerCase();
     const name = String(h.name || '').toLowerCase();
     const apiary = String(h.apiaries?.name || '').toLowerCase();
     return num.includes(q) || name.includes(q) || apiary.includes(q);
   });
 }, [allHives, hiveSearch]);

 // Når modalen åpnes med en forhåndsvalgt kube (fra inspeksjon),
 // sett den og søkefeltet tilsvarende.
 if (isOpen && initialHiveId && sicknessData.hiveId !== initialHiveId) {
   const hive = allHives.find((h) => h.id === initialHiveId);
   setSicknessData((prev) => ({ ...prev, hiveId: initialHiveId }));
   if (hive) setHiveSearch(`${hive.hive_number}${hive.apiaries?.name ? ` — ${hive.apiaries.name}` : ''}`);
 }

 const selectHive = (hive: any) => {
   setSicknessData((prev) => ({ ...prev, hiveId: hive.id }));
   setHiveSearch(`${hive.hive_number}${hive.apiaries?.name ? ` — ${hive.apiaries.name}` : ''}`);
   setShowHiveDropdown(false);
   // Preutfyll fra siste inspeksjon (én kilde til sannhet for delte felt)
   void prefillFromInspection(hive.id);
 };

 /**
  * Preutfyller felter som deler sannhet med inspeksjonen:
  * - Bie-atferd ← Gemytt (temperament)
  * - Varroa-telling ← siste VarroaScan i notater
  * - Mistenkt sykdom ↔ hint fra status (hvis 'Varroa mistanke')
  */
 const prefillFromInspection = async (hiveId: string) => {
   if (!hiveId) return;

   // Hvis vi har kontekst fra en pågående inspeksjon, bruk den først
   if (inspectionContext) {
     const behavior = temperamentToBehavior(inspectionContext.temperament);
     setSicknessData((prev) => ({
       ...prev,
       behavior,
       varroaCount: inspectionContext.varroaCount || prev.varroaCount,
       diseaseType:
         String(inspectionContext.status || '').toLowerCase().includes('varroa')
           ? 'Varroa'
           : prev.diseaseType,
     }));
     setPrefilledFromInspection({
       behavior: true,
       diseaseType: String(inspectionContext.status || '').toLowerCase().includes('varroa'),
     });
     return;
   }

   // Hent ellers siste lagrede inspeksjon
   try {
     const { data, error } = await supabase
       .from('inspections')
       .select('temperament, status, notes, inspection_date')
       .eq('hive_id', hiveId)
       .order('inspection_date', { ascending: false })
       .limit(1);
     if (error) throw error;

     const latest = data && data[0];
     if (!latest) return;

     const behavior = temperamentToBehavior(String(latest.temperament || ''));

     // Ekstraher varroa-telling fra notater hvis tilgjengelig
     const notes = String(latest.notes || '');
     const varroaMatch = notes.match(/LEK-VarroaScan[™\w]*:\s*(\d+)\s*midd/);

     setSicknessData((prev) => ({
       ...prev,
       behavior,
       varroaCount: varroaMatch ? varroaMatch[1] : prev.varroaCount,
       diseaseType:
         String(latest.status || '').toLowerCase().includes('varroa')
           ? 'Varroa'
           : prev.diseaseType,
     }));
   } catch (e) {
     console.error('Prefill from inspection failed:', e);
   }
 };

 // Når modalen åpnes, preutfyll fra pågående eller siste inspeksjon.
 useEffect(() => {
   if (!isOpen) return;
   const hiveId = sicknessData.hiveId || initialHiveId;
   if (hiveId) {
     void prefillFromInspection(hiveId);
   }
   // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isOpen]);

 // Hent siste VarroaScan-telling OG bilde fra valgt kubes siste inspeksjon.
 const fetchLastVarroaScan = async () => {
   if (!sicknessData.hiveId) {
     alert('Velg en kube først.');
     return;
   }
   setVarroaLoading(true);
   try {
     const { data, error } = await supabase
       .from('inspections')
       .select('notes, inspection_date')
       .eq('hive_id', sicknessData.hiveId)
       .order('inspection_date', { ascending: false })
       .limit(10);
     if (error) throw error;

     const scan = (data || [])
       .map((r) => {
         const notes = String(r.notes || '');
         const m = notes.match(/LEK-VarroaScan[™\w]*:\s*(\d+)\s*midd\s*\(est\.\s*lav:\s*(\d+)\s*·\s*høy:\s*(\d+)\)\s*—\s*risiko:\s*([^.\n]+)/);
         if (!m) return null;
         // Finn varroa-skanningsbildet ( ligger i inspection-images under vision/ )
         const visionUrls = notes
           .split('\n')
           .map((line) => line.match(/Bilde\s+\d+:\s+(https?:\/\/\S+)/i)?.[1])
           .filter((u): u is string => !!u && u.includes('/vision/'));
         // Foretrekk det annoterte bildet hvis tilgjengelig
         const annotated = visionUrls.find((u) => u.includes('_annotated'));
         return {
           count: m[1],
           low: m[2],
           high: m[3],
           risk: m[4].trim(),
           date: r.inspection_date,
           imageUrl: annotated || visionUrls[0] || null,
         };
       })
       .find(Boolean);

     if (scan) {
       setSicknessData((prev) => ({ ...prev, varroaCount: String(scan.count) }));
       // Legg ved varroabilde som dokumentasjon (URL er allerede i inspection-images)
       if (scan.imageUrl) {
         setVarroaImageUrl(scan.imageUrl);
       }
       const dateStr = scan.date ? new Date(scan.date).toLocaleDateString() : '';
       const imgMsg = scan.imageUrl ? '\n\nVarroabilde er lagt ved som dokumentasjon.' : '';
       alert(`Hentet VarroaScan fra ${dateStr}: ${scan.count} midd (est. ${scan.low}–${scan.high}), risiko: ${scan.risk}.${imgMsg}`);
     } else {
       alert('Ingen tidligere VarroaScan funnet for denne kuben.');
     }
   } catch (e: any) {
     console.error(e);
     alert('Kunne ikke hente VarroaScan: ' + (e?.message || 'ukjent feil'));
   } finally {
     setVarroaLoading(false);
   }
 };

 if (!isOpen) return null;

 const resetForm = () => {
 setSicknessImages([]);
 setPreviewUrls([]);
 setPreviewError(null);
 setVarroaImageUrl(null);
 setAwaitingConfirm(false);
 setPrefilledFromInspection({ behavior: false, diseaseType: false });
 setSicknessData({
 hiveId: '',
 varroaCount: '',
 behavior: 'Normal',
 diseaseType: 'Annet / Vet ikke',
 mortality: 'Lav',
 description: '',
 sharedWithMattilsynet: false
 });
 };

 const handleSubmit = async () => {
 // I mattilsyn-modus: bekreft først
 if (mode === 'mattilsyn' && !awaitingConfirm) {
   setAwaitingConfirm(true);
   return;
 }

 // Validate that at least one image is provided (egen opplasting ELLER hentet varroabilde)
 if (sicknessImages.length === 0 && !varroaImageUrl) {
 alert('Du må laste opp minst ett bilde før du kan sende rapporten. Dette er påkrevd for dokumentasjon.');
 return;
 }

 try {
 setUploading(true);
 const imageUrls: string[] = [];

 // Upload all images (direkte opplasting, samme mønster som inspeksjoner)
 for (const image of sicknessImages) {
 try {
 // Normaliser bildet (JPEG, begrens størrelse) — felles bildebehandling
 const normalized = await normalizeImage(image);
 const fileExt = normalized.name.split('.').pop() || 'jpg';
 const path = `${Date.now()}_${Math.random().toString(36).substring(2, 10)}.${fileExt}`;

 const { error: uploadError } = await supabase.storage
 .from('sickness-images')
 .upload(path, normalized, { upsert: true, contentType: normalized.type });

 if (uploadError) throw uploadError;

 const { data: { publicUrl } } = supabase.storage
 .from('sickness-images')
 .getPublicUrl(path);
 
 imageUrls.push(publicUrl);

 } catch (error: any) {
 console.error('Upload error for image:', image.name, error);
 const detail = error?.message || error?.details || String(error);
 throw new Error(`Kunne ikke laste opp bilde ${image.name}. ${detail}`);
 }
 }

 // Varroa-skanningsbildet hentet via "Hent siste" ligger allerede i
 // inspection-images-bucketen, så det trenger ikke lastes opp på nytt.
 if (varroaImageUrl) {
   imageUrls.push(varroaImageUrl);
 }

 // 1. AI Analysis Mock (PoC) - Use the first image
 let aiResult = null;
 if (sicknessImages.length > 0) {
 // Mock AI Analysis based on selected type or random
 const confidence = Math.floor(Math.random() * (98 - 70 + 1) + 70); // 70-98%
 const detected = sicknessData.diseaseType !== 'Annet / Vet ikke' 
 ? sicknessData.diseaseType 
 : ['Varroa', 'Yngelråte', 'Kalkyngel'][Math.floor(Math.random() * 3)];
 
 aiResult = {
 detected: detected,
 confidence: confidence,
 timestamp: new Date().toISOString()
 };
 }

 const aiDetails = aiResult 
 ? `\n\n[AI Analyse]\nFunnet: ${aiResult.detected}\nSikkerhet: ${aiResult.confidence}%`
 : "";

 const result = await submitSicknessReport({
 hiveId: sicknessData.hiveId,
 varroaCount: sicknessData.varroaCount,
 behavior: sicknessData.behavior,
 diseaseType: sicknessData.diseaseType,
 mortality: sicknessData.mortality,
 description: sicknessData.description,
 imageUrls: imageUrls,
 aiDetails: aiDetails,
 mode
 });

 if (!result.success) {
 throw new Error(result.error || 'Feil ved innsending');
 }

 // Synkroniser tilbake til pågående inspeksjon (én kilde til sannhet).
 // Sikrer at temperament, status og notater matcher meldingen.
 if (onSyncInspection && result.temperament) {
   onSyncInspection({
     temperament: result.temperament,
     status: result.inspectionStatus || 'Sykdom',
     notesAppend: result.inspectionNotes || '',
   });
 }

 const aiMsg = aiResult 
 ? `\n\n🤖 AI-Analyse (PoC):\nModellen gjenkjenner: ${aiResult.detected} (${aiResult.confidence}% sannsynlighet).`
 : "";

 const riskWarning = mode === 'internal'
   ? ''
   : '\n\n⚠️ Mulig smitte: Følg ekstra godt med på andre kuber i området, og unngå flytting av tavler mellom kuber før situasjonen er avklart.';
 
 const successMsg = mode === 'internal'
   ? `Sykemelding lagret i inspeksjonen.${aiMsg}`
   : `Melding sendt til Mattilsynet og Birøkter! 🚨${aiMsg}\n\nNabovarsel er sendt til ${result.neighborCount} birøktere i systemet (Pilot).${riskWarning}`;
 
 alert(successMsg);
 onClose();
 resetForm();
 if (onSuccess) onSuccess();
 } catch (e: any) {
 console.error(e);
 let msg = 'Ukjent feil';
 
 if (e instanceof Error) {
 msg = e.message;
 } else if (typeof e === 'object' && e !== null) {
 msg = e.message || e.details || e.hint || JSON.stringify(e);
 } else if (typeof e === 'string') {
 msg = e;
 }

 alert(`Kunne ikke sende rapport.\n\nDetaljer: ${msg}`);
 } finally {
 setAwaitingConfirm(false);
 setUploading(false);
 }
 };

 return (
 <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-[70]">
 <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 relative max-h-[90vh] overflow-y-auto">
 <button 
 onClick={onClose}
 className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
 >
 <X className="w-6 h-6" />
 </button>
 
 <div className="flex items-center gap-3 mb-6">
 <div className={`p-3 rounded-full ${mode === 'internal' ? 'bg-blue-100 text-blue-600' : 'bg-red-100 text-red-600'}`}>
 <Activity className="w-6 h-6" />
 </div>
 <div>
 <h2 className="text-xl font-bold text-gray-900">
   {mode === 'internal'
     ? `Sykemelding${selectedHive?.hive_number ? ` for ${selectedHive.hive_number}` : ''}`
     : 'Meld sykdom / avvik'}
 </h2>
 {mode === 'internal' ? (
   <p className="text-xs text-gray-500">Lagres kun internt i inspeksjonshistorikken</p>
 ) : (
   <p className="text-xs text-gray-500">Sendes direkte til ansvarlig i Mattilsynet</p>
 )}
 </div>
 </div>

 <div className="space-y-4">
 {/* Hive Selector — søkebar (viktig med mange kuber) */}
 <div>
 <label className="block text-sm font-medium text-gray-700 mb-1">Gjelder hvilken kube?</label>
 <div className="relative">
   <div className="relative">
     <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
     <input
       type="text"
       value={hiveSearch}
       onChange={(e) => { setHiveSearch(e.target.value); setShowHiveDropdown(true); setSicknessData((p) => ({ ...p, hiveId: '' })); }}
       onFocus={() => setShowHiveDropdown(true)}
       onBlur={() => setTimeout(() => setShowHiveDropdown(false), 150)}
       placeholder="Søk på kube-nummer eller bigård…"
       className="w-full pl-10 pr-3 p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-honey-500"
     />
   </div>
   {showHiveDropdown && (
     <div className="absolute z-50 w-full mt-1 max-h-64 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg">
       {filteredHives.length === 0 ? (
         <div className="p-3 text-sm text-gray-500">Ingen kuber funnet.</div>
       ) : (
         filteredHives.map((h) => (
           <button
             key={h.id}
             type="button"
             onMouseDown={() => selectHive(h)}
             className="w-full text-left px-3 py-2 text-sm hover:bg-honey-50 border-b border-gray-100 last:border-0"
           >
             <span className="font-medium">{h.hive_number}</span>
             {h.apiaries?.name ? <span className="text-gray-500"> — {h.apiaries.name}</span> : null}
           </button>
         ))
       )}
     </div>
   )}
 </div>
 {selectedHive && (
   <p className="mt-1 text-xs text-green-700">✓ Valgt: {selectedHive.hive_number}{selectedHive.apiaries?.name ? ` — ${selectedHive.apiaries.name}` : ''}</p>
 )}
 </div>

 <div className="grid grid-cols-2 gap-4">
 <div>
 <label className="block text-sm font-medium text-gray-700 mb-1">Varroa-telling</label>
 <div className="flex gap-2">
 <input 
 type="number" 
 placeholder="Antall"
 value={sicknessData.varroaCount}
 onChange={(e) => setSicknessData({...sicknessData, varroaCount: e.target.value})}
 className="w-full p-3 border border-gray-200 rounded-xl"
 />
 <button
 type="button"
 onClick={fetchLastVarroaScan}
 disabled={varroaLoading}
 title="Hent siste VarroaScan fra valgt kube"
 className="shrink-0 px-3 py-2 bg-amber-100 text-amber-800 rounded-xl hover:bg-amber-200 disabled:opacity-50 flex items-center gap-1 text-sm"
 >
 {varroaLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bug className="w-4 h-4" />}
 Hent siste
 </button>
 </div>
 </div>
 <div>
 <label className="block text-sm font-medium text-gray-700 mb-1">Dødelighet</label>
 <select
 value={sicknessData.mortality}
 onChange={(e) => setSicknessData({...sicknessData, mortality: e.target.value})}
 className="w-full p-3 border border-gray-200 rounded-xl bg-white"
 >
 <option value="Lav">Lav</option>
 <option value="Middels">Middels</option>
 <option value="Høy">Høy</option>
 <option value="Kritisk">Kritisk</option>
 </select>
 </div>
 </div>

 <div className="grid grid-cols-2 gap-4">
 <div>
 <label className="block text-sm font-medium text-gray-700 mb-1">
   Bie-atferd <span className="text-[10px] text-amber-600 font-normal">↔ synkronisert med inspeksjon</span>
 </label>
 <select
 value={sicknessData.behavior}
 onChange={(e) => {
   if (prefilledFromInspection.behavior) {
     const ok = confirm(
       'Du endrer nå opplysninger som vil bli endret i inspeksjonsskjemaet.\n\nVil du endre?\n\nVelger du "Avbryt" beholdes verdien fra inspeksjonen.'
     );
     if (!ok) return;
     setPrefilledFromInspection((p) => ({ ...p, behavior: false }));
   }
   setSicknessData({...sicknessData, behavior: e.target.value});
 }}
 className="w-full p-3 border border-gray-200 rounded-xl bg-white"
 >
 <option value="Normal">Normal</option>
 <option value="Aggressiv">Aggressiv</option>
 <option value="Slapp/Rolig">Slapp/Rolig</option>
 <option value="Svermetendens">Svermetendens</option>
 </select>
 </div>
 <div>
 <label className="block text-sm font-medium text-gray-700 mb-1">Mistenkt sykdom</label>
 <select
 value={sicknessData.diseaseType}
 onChange={(e) => {
   if (prefilledFromInspection.diseaseType) {
     const ok = confirm(
       'Du endrer nå opplysninger som vil bli endret i inspeksjonsskjemaet.\n\nVil du endre?\n\nVelger du "Avbryt" beholdes verdien fra inspeksjonen.'
     );
     if (!ok) return;
     setPrefilledFromInspection((p) => ({ ...p, diseaseType: false }));
   }
   setSicknessData({...sicknessData, diseaseType: e.target.value});
 }}
 className="w-full p-3 border border-gray-200 rounded-xl bg-white"
 >
 <option value="Annet / Vet ikke">Annet / Vet ikke</option>
 <option value="Lukket yngelråte">Lukket yngelråte (meldepliktig)</option>
 <option value="Åpen yngelråte">Åpen yngelråte</option>
 <option value="Varroa">Varroa</option>
 <option value="Nosema">Nosema</option>
 <option value="Kalkyngel">Kalkyngel</option>
 </select>
 </div>
 </div>

 <div>
 <label className="block text-sm font-medium text-gray-700 mb-1">Beskrivelse av symptomer</label>
 <div className="relative">
 <textarea 
 value={sicknessData.description}
 onChange={(e) => setSicknessData({...sicknessData, description: e.target.value})}
 placeholder="Beskriv hva du ser... (Du kan bruke stemmen)"
 className="w-full p-3 border border-gray-200 rounded-xl min-h-[80px] text-sm focus:ring-2 focus:ring-red-500 outline-none"
 />
 {isSupported && (
 <button
 type="button"
 onClick={toggleListening}
 className={`absolute bottom-3 right-3 p-2 rounded-full transition-colors ${isListening ? 'bg-red-500 text-white animate-pulse' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}
 title="Bruk stemme til tekst"
 >
 {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
 </button>
 )}
 </div>
 </div>

 <div>
 <label className="block text-sm font-medium text-gray-700 mb-1">Last opp bilde (Påkrevd)</label>
 <div className="space-y-4">
 <div 
 onClick={() => sicknessImages.length < 4 && fileInputRef.current?.click()}
 className={`border-2 border-dashed border-gray-300 rounded-xl p-4 flex flex-col items-center justify-center text-gray-500 hover:bg-gray-50 transition-colors relative overflow-hidden ${sicknessImages.length >= 4 ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
 >
 <Camera className="w-6 h-6 mb-1 text-gray-400" />
 <span className="text-xs font-medium">
 {sicknessImages.length >= 4 
 ? 'Maks antall bilder nådd (4)' 
 : 'Trykk for å legge til bilder (Maks 4)'}
 </span>
 </div>

 {sicknessImages.length > 0 && (
 <div className="grid grid-cols-2 gap-3">
 {sicknessImages.map((file, index) => (
 <div key={index} className="relative bg-gray-50 rounded-lg p-2 border border-gray-100">
 <div className="relative w-full h-24 mb-2 rounded overflow-hidden bg-gray-200">
 {previewUrls[index] ? (
 <Image
 src={previewUrls[index]}
 alt={`Preview ${index + 1}`}
 fill
 sizes="200px"
 unoptimized
 className="object-cover"
 />
 ) : (
 <div className="w-full h-full flex items-center justify-center text-[10px] text-gray-500 text-center p-1">
 {previewError && !previewUrls[index] ? 'Ingen visning (HEIC)' : 'Laster...'}
 </div>
 )}
 </div>
 <div className="flex justify-between items-center px-1">
 <span className="text-[10px] font-medium text-gray-600 truncate max-w-[80px]">
 {file.name}
 </span>
 <button
 type="button"
 onClick={(e) => {
 e.stopPropagation();
 const newImages = [...sicknessImages];
 newImages.splice(index, 1);
 setSicknessImages(newImages);
 
 const newUrls = [...previewUrls];
 newUrls.splice(index, 1);
 setPreviewUrls(newUrls);
 }}
 className="text-[10px] text-red-600 hover:text-red-800"
 >
 Fjern
 </button>
 </div>
 </div>
 ))}
 </div>
 )}

 {/* Varroa-skanningsbilde hentet via "Hent siste" — ligger allerede i inspection-images */}
 {varroaImageUrl && (
 <div className="mt-3">
 <p className="text-[11px] text-amber-700 font-medium mb-1">🪲 Varroabilde (hentet)</p>
 <div className="relative bg-amber-50 rounded-lg p-2 border border-amber-200 w-32">
 <div className="relative w-full h-24 mb-2 rounded overflow-hidden bg-gray-200">
 <Image
 src={varroaImageUrl}
 alt="Varroaskanning"
 fill
 sizes="128px"
 unoptimized
 className="object-cover"
 />
 </div>
 <button
 type="button"
 onClick={() => setVarroaImageUrl(null)}
 className="text-[10px] text-red-600 hover:text-red-800 w-full text-center"
 >
 Fjern
 </button>
 </div>
 </div>
 )}
 </div>
 <input 
 ref={fileInputRef}
 type="file" 
 accept="image/*"
 multiple
 className="hidden" 
 onChange={async (e) => {
 if (e.target.files && e.target.files.length > 0) {
 const newFiles = Array.from(e.target.files);
 
 if (sicknessImages.length + newFiles.length > 4) {
 alert('Du kan maksimalt laste opp 4 bilder.');
 return;
 }

 setPreviewError(null);
 
 for (const file of newFiles) {
 // Handle HEIC conversion to JPEG for browser preview
 const isHeic = /\.heic$/i.test(file.name) || file.type === 'image/heic' || file.type === 'image/heif';
 
 if (isHeic) {
 try {
 const heic2any = (await import('heic2any')).default;
 const convertedBlob = await heic2any({
 blob: file,
 toType: 'image/jpeg',
 quality: 0.85
 }) as Blob;
 const convertedFile = new File([convertedBlob], file.name.replace(/\.heic$/i, '.jpg'), { type: 'image/jpeg' });
 
 setSicknessImages(prev => [...prev, convertedFile]);
 const url = URL.createObjectURL(convertedBlob);
 setPreviewUrls(prev => [...prev, url]);
 } catch (err) {
 console.error('HEIC conversion failed:', err);
 setPreviewError('Noen bilder (HEIC) kunne ikke forhåndsvises, men blir sendt.');
 setSicknessImages(prev => [...prev, file]);
 setPreviewUrls(prev => [...prev, '']); // Empty string placeholder
 }
 } else {
 setSicknessImages(prev => [...prev, file]);
 const url = URL.createObjectURL(file);
 setPreviewUrls(prev => [...prev, url]);
 }
 }
 }
 }}
 />
 </div>

 {profile?.role !== 'beekeeper' && mode === 'mattilsyn' && (
 <div className="bg-blue-50 p-3 rounded-lg flex gap-2 text-xs text-blue-800">
 <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
 <p>Mattilsynet vil vurdere bildet for å se om det krever utrykning eller er &quot;falsk alarm&quot;. Du hører fra oss!</p>
 </div>
 )}

 {mode === 'mattilsyn' && awaitingConfirm && (
 <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 text-xs text-amber-900">
   <p className="font-semibold mb-2">⚠️ Denne meldingen går til Mattilsynet. Er du sikker?</p>
   <div className="flex gap-2">
     <button
       type="button"
       onClick={() => setAwaitingConfirm(false)}
       disabled={uploading}
       className="flex-1 py-2 bg-gray-200 text-gray-700 rounded-lg font-medium hover:bg-gray-300 disabled:opacity-50"
     >
       Avbryt
     </button>
     <button
       type="button"
       onClick={handleSubmit}
       disabled={uploading}
       className="flex-1 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 disabled:opacity-50"
     >
       Ja, send
     </button>
   </div>
 </div>
 )}

 <button 
 onClick={handleSubmit}
 disabled={uploading || (mode === 'mattilsyn' && awaitingConfirm)}
 className={`w-full font-bold py-3 rounded-xl shadow-lg disabled:opacity-50 disabled:cursor-not-allowed ${
   mode === 'internal'
     ? 'bg-blue-600 text-white hover:bg-blue-700'
     : 'bg-red-600 text-white hover:bg-red-700'
 }`}
 >
 {uploading
   ? (mode === 'internal' ? 'Lagrer...' : 'Sender rapport...')
   : (mode === 'internal' ? 'Lagre til inspeksjon' : 'Send Rapport')}
 </button>
 <button
 type="button"
 onClick={resetForm}
 disabled={uploading}
 className="w-full mt-2 text-xs text-gray-500 underline disabled:opacity-50"
 >
 Nullstill skjema
 </button>
 </div>
 </div>
 </div>
 );
}
