'use server';

import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { behaviorToTemperament } from '@/lib/sickness';

interface SicknessReportData {
  hiveId: string;
  varroaCount: string;
  behavior: string;
  diseaseType: string;
  mortality: string;
  description: string;
  imageUrls?: string[];
  aiDetails?: string;
}

export async function getSignedUploadUrl(fileName: string) {
  const adminClient = await createAdminClient();
  
  // Ensure bucket exists first
  const { error: bucketError } = await adminClient.storage.createBucket('sickness-images', {
    public: true,
    fileSizeLimit: 10485760, // Increased to 10MB
    allowedMimeTypes: ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
  });
  
  // Ignore bucket already exists error
  if (bucketError && !bucketError.message.includes('already exists')) {
    console.error('Error ensuring bucket exists:', bucketError);
  }

  // Create signed URL for upload (valid for 60 seconds)
  const { data, error } = await adminClient.storage
    .from('sickness-images')
    .createSignedUploadUrl(fileName);

  if (error) {
    console.error('Error creating signed upload URL:', error);
    throw new Error('Kunne ikke forberede bildeopplasting');
  }

  return { signedUrl: data.signedUrl, token: data.token, path: data.path };
}

export async function submitSicknessReport(data: SicknessReportData) {
  const supabase = await createClient();
  const adminClient = await createAdminClient();

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Du må være logget inn for å sende rapport");

    // Finn hveiers ID slik at loggen tilhører riktig konto (ikke rapporterens)
    let hiveOwnerId = user.id;
    let hiveNumber = '';
    if (data.hiveId) {
      try {
        const { data: hiveRow } = await adminClient
          .from('hives')
          .select('user_id, hive_number')
          .eq('id', data.hiveId)
          .maybeSingle();
        if (hiveRow?.user_id) hiveOwnerId = String(hiveRow.user_id);
        if (hiveRow?.hive_number) hiveNumber = String(hiveRow.hive_number);
      } catch {}
    }

    // --- ÉN KILDE TIL SANNHET: opprett en inspeksjonspost fra meldingen ---
    // Sykdomsmeldingen er i praksis en inspeksjon der man observerer symptomer.
    // Ved å lagre den som en inspeksjon blir temperament (bie-atferd), status,
    // notater (symptomer) og bilder en del av kubens inspeksjonshistorie, og
    // felt som matcher er garantert like.
    const temperament = behaviorToTemperament(data.behavior);
    const inspectionStatus =
      String(data.diseaseType || '').toLowerCase().includes('varroa')
        ? 'Varroa mistanke'
        : 'Sykdom';
    const today = new Date().toISOString().split('T')[0];

    // Bygg notater med alle meldingsfeltene slik at det blir en komplett
    // dokumentasjon i inspeksjonshistorikken.
    const imageLines =
      data.imageUrls && data.imageUrls.length > 0
        ? data.imageUrls.map((u, i) => `Bilde ${i + 1}: ${u}`).join('\n')
        : '';
    const inspectionNotes = [
      `[SYKDOMSMELDING] Mistenkt sykdom: ${data.diseaseType}`,
      `Dødlighet: ${data.mortality}`,
      data.varroaCount ? `Varroa-telling: ${data.varroaCount}` : null,
      data.description ? `Symptomer: ${data.description}` : null,
      data.aiDetails?.trim() || null,
      imageLines || null,
    ]
      .filter(Boolean)
      .join('\n');

    const inspectionPayload: any = {
      hive_id: data.hiveId || null,
      user_id: hiveOwnerId,
      inspection_date: today,
      time: new Date().toTimeString().split(' ')[0].substring(0, 5),
      temperament,
      status: inspectionStatus,
      notes: inspectionNotes,
    };
    if (data.imageUrls && data.imageUrls.length > 0) {
      inspectionPayload.image_url = data.imageUrls[0];
    }

    let inspectionId: string | null = null;
    try {
      const { data: inspRes, error: inspErr } = await adminClient
        .from('inspections')
        .insert(inspectionPayload)
        .select('id')
        .single();
      if (!inspErr && inspRes?.id) {
        inspectionId = String(inspRes.id);
      } else if (inspErr) {
        console.error('Failed to create inspection from sickness report:', inspErr);
      }
    } catch (e) {
      console.error('Exception creating inspection from sickness report:', e);
    }

    // Bygg hive_logg-detaljer (for Mattilsynet-varsler)
    const imageString = data.imageUrls && data.imageUrls.length > 0
      ? `\nBilder: ${data.imageUrls.join(', ')}`
      : '';

    const details =
      `Sykdom: ${data.diseaseType}, Atferd: ${data.behavior}, Død: ${data.mortality}, Varroa: ${data.varroaCount}. ` +
      `Beskrivelse: ${data.description}${imageString}${data.aiDetails || ''}` +
      (inspectionId ? `\nInspeksjon: ${inspectionId}` : '');

    const { error: logError } = await adminClient.from('hive_logs').insert({
      hive_id: data.hiveId || null,
      user_id: hiveOwnerId,
      action: 'SYKDOM',
      details: data.hiveId ? details : `(Generell Rapport) ${details}`,
      shared_with_mattilsynet: true,
      created_at: new Date().toISOString()
    });

    if (logError) throw logError;

    // Audit Log for verification
    await adminClient.from('admin_logs').insert({
        action: 'SICKNESS_REPORT_RECEIVED',
        details: `Report from ${user.email} for Hive ${data.hiveId || 'Generell'} (${hiveNumber || 'n/a'}). Disease: ${data.diseaseType}`,
        target_id: user.id
    });

    // 2. "Neighbor Alert" - Find other beekeepers
    // Since we don't have lat/lon coordinates in the current 'location' string field,
    // we will alert ALL other beekeepers for this pilot phase to ensure safety.
    // In production, this should use PostGIS or lat/lon columns.
    
    const { data: otherBeekeepers, error: userError } = await adminClient
        .from('profiles')
        .select('id, full_name')
        // .eq('role', 'beekeeper') // Removed to ensure all pilot users get alerts
        .neq('id', user.id); // Exclude self

    if (userError) {
        console.error("Failed to fetch neighbors for alert:", userError);
    } else if (otherBeekeepers && otherBeekeepers.length > 0) {
        // Create alert logs for neighbors
        const alerts = otherBeekeepers.map(bk => ({
            user_id: bk.id,
            action: 'SYKDOM', // Using SYKDOM so it shows up in their dashboard alerts
            details: `NABOVARSEL: Smitte (${data.diseaseType}) rapportert i ditt område. Sjekk dine kuber! \n(Dette er et automatisk varsel sendt til birøktere i pilot-gruppen)`,
            created_at: new Date().toISOString(),
            shared_with_mattilsynet: false // No need to spam Mattilsynet with the alerts
        }));

        const { error: alertError } = await adminClient
            .from('hive_logs')
            .insert(alerts);
            
        if (alertError) {
            console.error("Failed to send neighbor alerts:", alertError);
        }
    }

    return {
      success: true,
      neighborCount: otherBeekeepers?.length || 0,
      inspectionId,
      temperament,
      inspectionStatus,
      inspectionNotes,
    };

  } catch (error: any) {
    console.error("Error submitting sickness report:", error);
    return { success: false, error: error.message };
  }
}
