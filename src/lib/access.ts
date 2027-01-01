// En sannhet for tilgangskontroll i appen.
// Alle tilgangssjekker (eier, admin, medlem via account_access) skal gå gjennom her.

export type AccessLevel = 'owner' | 'admin' | 'member' | 'none';

type DbClient = {
  from: (table: string) => any;
};

/**
 * Hent brukerens rolle fra profiles. Returnerer null hvis ikke funnet.
 * Én sannhet for rolle-henting i stedet for spredte profiles.select('role')-kall.
 */
export async function getUserRole(supabase: DbClient, userId: string): Promise<string | null> {
  if (!userId) return null;
  try {
    const { data } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();
    const role = String(data?.role || '').trim();
    return role || null;
  } catch {
    return null;
  }
}

/**
 * Sjekk om brukeren er admin via profiles.role.
 */
export async function isAdminUser(supabase: DbClient, userId: string): Promise<boolean> {
  if (!userId) return false;
  try {
    const { data } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();
    return String(data?.role || '').trim().toLowerCase() === 'admin';
  } catch {
    return false;
  }
}

/**
 * Sjekk om brukeren har en gitt tilleggsrolle (f.eks. 'kb_curator', 'kb_reviewer').
 * Admin har alltid tilgang. Bruker user_roles-tabellen + profiles.role.
 */
export async function hasRole(
  supabase: DbClient,
  userId: string,
  roleKey: string
): Promise<boolean> {
  if (!userId || !roleKey) return false;
  if (await isAdminUser(supabase, userId)) return true;
  try {
    const { data } = await supabase
      .from('user_roles')
      .select('role_key')
      .eq('user_id', userId)
      .eq('role_key', roleKey)
      .maybeSingle();
    return Boolean(data);
  } catch {
    return false;
  }
}

/**
 * Akademi-roller (LEK-Bieakademiet™). Admin har alltid tilgang via hasRole().
 */
export async function isInstructor(supabase: DbClient, userId: string): Promise<boolean> {
  return hasRole(supabase, userId, 'bk_instructor');
}

export async function isCourseAdmin(supabase: DbClient, userId: string): Promise<boolean> {
  return hasRole(supabase, userId, 'bk_course_admin');
}

export async function isCertifier(supabase: DbClient, userId: string): Promise<boolean> {
  return hasRole(supabase, userId, 'bk_certifier');
}

/**
 * Er brukeren en del av akademi-staben (kursadmin, instruktør, sertifiserer eller admin)?
 */
export async function isAcademyStaff(supabase: DbClient, userId: string): Promise<boolean> {
  if (!userId) return false;
  if (await isAdminUser(supabase, userId)) return true;
  const [instructor, courseAdmin, certifier] = await Promise.all([
    isInstructor(supabase, userId),
    isCourseAdmin(supabase, userId),
    isCertifier(supabase, userId),
  ]);
  return instructor || courseAdmin || certifier;
}

/**
 * Sjekk om brukeren har account_access-tilgang til en gitt eier.
 * Returnerer true hvis brukeren ER eieren eller er medlem via account_access.
 */
export async function hasAccountAccess(
  supabase: DbClient,
  userId: string,
  ownerId: string
): Promise<boolean> {
  if (!userId || !ownerId) return false;
  if (userId === ownerId) return true;
  try {
    const { data } = await supabase
      .from('account_access')
      .select('owner_id, member_id')
      .eq('owner_id', ownerId)
      .eq('member_id', userId)
      .maybeSingle();
    return Boolean(data);
  } catch {
    return false;
  }
}

/**
 * Løs hvilket tilgangsnivå brukeren har til en eiers data.
 * Prioritering: eier > admin > medlem (account_access) > ingen.
 */
export async function resolveAccess(
  supabase: DbClient,
  userId: string,
  ownerId: string
): Promise<AccessLevel> {
  if (!userId) return 'none';
  if (ownerId && userId === ownerId) return 'owner';
  if (await isAdminUser(supabase, userId)) return 'admin';
  if (ownerId && (await hasAccountAccess(supabase, userId, ownerId))) return 'member';
  return 'none';
}

/**
 * For batch-operasjoner (f.eks. QR-skann av flere kuber):
 * returner en Set med eier-ID-er brukeren har tilgang til.
 * Admin får alle. Vanlige brukere får egen ID + eier-ID-er fra account_access.
 */
export async function getAccessibleOwnerIds(
  supabase: DbClient,
  userId: string,
  ownerIds: string[],
  isAdmin = false
): Promise<Set<string>> {
  const unique = Array.from(
    new Set(ownerIds.map((id) => String(id || '').trim()).filter(Boolean))
  );
  if (isAdmin) return new Set(unique);

  const others = unique.filter((id) => id !== userId);
  const allowed = new Set<string>([userId]);
  if (others.length === 0) return allowed;

  try {
    const { data } = await supabase
      .from('account_access')
      .select('owner_id')
      .in('owner_id', others)
      .eq('member_id', userId);
    for (const row of Array.isArray(data) ? data : []) {
      const id = String((row as any)?.owner_id || '').trim();
      if (id) allowed.add(id);
    }
  } catch {}
  return allowed;
}
