
'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { createClient } from '@/utils/supabase/client';
import { 
  OfflineInspection, 
  saveOfflineInspection, 
  getPendingInspections, 
  deleteOfflineInspection 
} from '@/utils/offline-storage';

interface OfflineContextType {
  isOffline: boolean;
  pendingCount: number;
  saveInspection: (
    data: Omit<OfflineInspection, 'id' | 'timestamp'> & { id?: string }
  ) => Promise<void>;
  sync: () => Promise<void>;
}

const OfflineContext = createContext<OfflineContextType | undefined>(undefined);

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const [isOffline, setIsOffline] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    const isEnabled =
      process.env.NODE_ENV === 'production' || process.env.NEXT_PUBLIC_PWA === 'true';

    if (!isEnabled) return;
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;

    navigator.serviceWorker.ready.catch(() => {});
  }, []);

  // Check initial count
  useEffect(() => {
    getPendingInspections().then(list => setPendingCount(list.length)).catch(console.error);
  }, []);

  const sync = useCallback(async () => {
    if (isSyncing) return;
    
    try {
      const pending = await getPendingInspections();
      if (pending.length === 0) return;

      setIsSyncing(true);
      console.log(`Syncing ${pending.length} inspections...`);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        console.error('Cannot sync: User not logged in');
        return;
      }

      let successCount = 0;

      for (const item of pending) {
        try {
          // Get user from session (should be valid since we just checked)
          // But for the record insertion, we use the user.id
          
          const bucket = item.action === 'FULL_INSPECTION' ? 'inspection-images' : 'hive-images';
          const files = (item.images && item.images.length > 0 ? item.images : (item.image ? [item.image] : []));
          const uploadedUrls: string[] = [];

          for (let i = 0; i < files.length; i++) {
            const f = files[i];
            const ext = String(f.name || '').split('.').pop() || 'jpg';
            const filePath = `${item.hiveId}/${item.id}/${i + 1}.${ext}`;

            const { error: uploadError } = await supabase.storage
              .from(bucket)
              .upload(filePath, f.blob, { upsert: true });

            if (uploadError) {
              console.error('Image upload failed for item', item.id, uploadError);
              throw uploadError;
            }

            const { data: { publicUrl } } = supabase.storage.from(bucket).getPublicUrl(filePath);
            uploadedUrls.push(publicUrl);
          }

          const imageUrl = uploadedUrls.length > 0 ? uploadedUrls[0] : null;

          if (item.action === 'FULL_INSPECTION') {
             let ownerId = user.id;
             try {
               const { data: hiveRow } = await supabase
                 .from('hives')
                 .select('user_id')
                 .eq('id', item.hiveId)
                 .maybeSingle();
               if (hiveRow?.user_id) ownerId = String(hiveRow.user_id);
             } catch {}

             // 1. Insert Inspection
             const inspectionId = item?.data?.inspection?.id || item.id;
             const baseNotes = String(item?.data?.inspection?.notes || '');
             const extraUrls = uploadedUrls.slice(1);
             const hasAnyExtraAlready = extraUrls.some((u) => baseNotes.includes(u));
             const notesWithPhotos =
               extraUrls.length > 0 && !hasAnyExtraAlready
                 ? `${baseNotes}${baseNotes ? '\n' : ''}${extraUrls.map((u, idx) => `Bilde ${idx + 2}: ${u}`).join('\n')}`
                 : baseNotes;

             const isMissingColumn = (err: any, col: string) => {
               const code = String(err?.code || '');
               const msg = String(err?.message || err || '').toLowerCase();
               return code === '42703' || msg.includes(`column \"${col}\"`) || (msg.includes(col) && msg.includes('does not exist'));
             };

             const insertPayload: any = {
               ...item.data.inspection,
               id: inspectionId,
               image_url: imageUrl,
               notes: notesWithPhotos,
               user_id: ownerId
             };

             let inspectionError: any = null;
             const payloadToInsert: any = { ...insertPayload };
             for (let i = 0; i < 4; i++) {
               const res = await supabase.from('inspections').insert(payloadToInsert);
               inspectionError = res.error;
               if (!inspectionError) break;
               if (isMissingColumn(inspectionError, 'queen_side') && 'queen_side' in payloadToInsert) {
                 try { delete payloadToInsert.queen_side; } catch {}
                 continue;
               }
               if (isMissingColumn(inspectionError, 'performed_actions') && 'performed_actions' in payloadToInsert) {
                 try { delete payloadToInsert.performed_actions; } catch {}
                 continue;
               }
               break;
             }
             if (inspectionError) {
               const msg = String((inspectionError as any)?.message || '');
               const isDuplicate =
                 (inspectionError as any)?.code === '23505' || msg.toLowerCase().includes('duplicate');
               if (!isDuplicate) throw inspectionError;
             }

             // 2. Update Hive (konfliktløst: kun nyere inspeksjon vinner)
             // Tidligere ble hives.status og last_inspection_date overskrevet
             // blindt, noe som kunne overskrive nyere serverdata (f.eks. fra
             // en annen enhet) med eldre offline-data. Nå bruker vi en RPC
             // som bare oppdaterer hvis offline-inspeksjonsdatoen er nyere
             // enn serverens last_inspection_date. Alt skjer atomisk.
             const hiveUpdate = item.data.hiveUpdate || {};
             const inspectionDate = hiveUpdate.last_inspection_date
               ? new Date(hiveUpdate.last_inspection_date)
               : null;

             if (inspectionDate && !isNaN(inspectionDate.getTime())) {
               const { data: hiveSyncResult, error: hiveSyncError } = await supabase
                 .rpc('sync_hive_status_if_newer', {
                   p_hive_id: item.hiveId,
                   p_status: hiveUpdate.status ?? null,
                   p_inspection_date: inspectionDate.toISOString().slice(0, 10)
                 });

               if (hiveSyncError) {
                 console.error('Hive status sync failed for hive', item.hiveId, hiveSyncError);
                 throw hiveSyncError;
               }

               if (hiveSyncResult === 'skipped') {
                 console.log(
                   `Hive ${item.hiveId}: offline-inspeksjon var eldre enn serverdata — status beholdt (inspeksjonen logges likevel).`
                 );
               }
             }

             // 3. Log
             const { error: logInsertError } = await supabase.from('hive_logs').insert({
                id: item.id,
                hive_id: item.hiveId,
                user_id: user.id,
                action: 'INSPEKSJON',
                details: item.details,
                created_at: new Date(item.timestamp).toISOString()
             });
             if (logInsertError) {
               const msg = String((logInsertError as any)?.message || '');
               const isDuplicate =
                 (logInsertError as any)?.code === '23505' || msg.toLowerCase().includes('duplicate');
               if (!isDuplicate) throw logInsertError;
             }

          } else {
            // Default/Simple Log (Modal)
            const { error: insertError } = await supabase.from('hive_logs').insert({
                id: item.id,
                user_id: user.id,
                hive_id: item.hiveId,
                action: item.action,
                details: item.details,
                image_url: imageUrl,
                shared_with_mattilsynet: item.sharedWithMattilsynet,
                data: item.data,
                created_at: new Date(item.timestamp).toISOString()
            });
            if (insertError) throw insertError;
          }

          // Remove from local DB
          await deleteOfflineInspection(item.id);
          successCount++;
          
        } catch (e) {
          console.error('Failed to sync item', item.id, e);
          // Keep in DB to try again later
        }
      }

      const remaining = await getPendingInspections();
      setPendingCount(remaining.length);

      if (successCount > 0) {
        alert(`${successCount} inspeksjoner ble synkronisert fra offline-lageret!`);
      }

    } catch (e) {
      console.error('Sync failed:', e);
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, supabase]);

  // Network listeners
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      console.log('App is online - attempting sync...');
      sync();
    };
    const handleOffline = () => {
      setIsOffline(true);
      console.log('App is offline');
    };

    // Set initial state
    setIsOffline(!navigator.onLine);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [sync]);

  const saveInspection = async (data: Omit<OfflineInspection, 'id' | 'timestamp'> & { id?: string }) => {
    const { id, ...rest } = data;
    const inspection: OfflineInspection = {
      ...rest,
      id: id || crypto.randomUUID(),
      timestamp: Date.now(),
    };
    
    await saveOfflineInspection(inspection);
    setPendingCount(prev => prev + 1);
    
    // Feedback
    // If we had a toast library we'd use it. For now, we rely on the calling component to show feedback,
    // or we could add a global toast here.
  };

  return (
    <OfflineContext.Provider value={{ isOffline, pendingCount, saveInspection, sync }}>
      {children}
      {/* Visual Indicator for Offline Mode */}
      {isOffline && (
        <div className="fixed bottom-20 left-4 right-4 md:left-auto md:right-8 md:bottom-8 z-50 bg-gray-900 text-white px-4 py-3 rounded-lg shadow-lg flex items-center justify-between animate-in slide-in-from-bottom-5">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            <span className="text-sm font-medium">Du er offline</span>
          </div>
          <span className="text-xs text-gray-400">Endringer lagres lokalt</span>
        </div>
      )}
      {/* Visual Indicator for Pending Sync (when online but pending exists) */}
      {!isOffline && pendingCount > 0 && (
        <div className="fixed bottom-20 left-4 right-4 md:left-auto md:right-8 md:bottom-8 z-50 bg-blue-600 text-white px-4 py-3 rounded-lg shadow-lg flex items-center justify-between animate-in slide-in-from-bottom-5">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            <span className="text-sm font-medium">Synkroniserer {pendingCount} endringer...</span>
          </div>
        </div>
      )}
    </OfflineContext.Provider>
  );
}

export const useOffline = () => {
  const context = useContext(OfflineContext);
  if (context === undefined) {
    throw new Error('useOffline must be used within an OfflineProvider');
  }
  return context;
};
