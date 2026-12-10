'use server';

import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { revalidatePath } from 'next/cache';
import { getMailService } from '@/services/mail';
import { MailAttachment } from '@/services/mail/types';

export async function getMyMessages(folder: string = 'inbox') {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Ikke logget inn' };

  // Get user profile to find email alias
  const { data: profile } = await supabase
    .from('profiles')
    .select('email_alias, has_email_access')
    .eq('id', user.id)
    .single();

  if (!profile?.has_email_access || !profile?.email_alias) {
    return { error: 'E-post er ikke aktivert' };
  }

  // Use MailService instead of direct DB access
  const mailService = await getMailService(supabase);
  return await mailService.getInbox(profile.email_alias, folder);
}

export async function sendMessage(to: string, subject: string, body: string, attachments: MailAttachment[] = []) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: 'Ikke logget inn' };

  // Get user profile to find email alias
  const { data: profile } = await supabase
    .from('profiles')
    .select('email_alias, has_email_access')
    .eq('id', user.id)
    .single();

  if (!profile?.has_email_access || !profile?.email_alias) {
    return { error: 'E-post er ikke aktivert' };
  }

  // Use MailService instead of direct DB access
  const mailService = await getMailService(supabase);
  const result = await mailService.sendMail(profile.email_alias, to, subject, body, user.id, attachments);

  if (result.error) return { error: result.error };

  revalidatePath('/dashboard/mail');
  return { success: true };
}

export async function markAsRead(messageId: string) {
    const supabase = await createClient();
    // Use MailService instead of direct DB access
    const mailService = await getMailService(supabase);
    const result = await mailService.markAsRead(messageId);
    
    if (result.error) return { error: result.error };
    
    revalidatePath('/dashboard/mail');
    return { success: true };
}

export async function deleteMessage(messageId: string) {
    const supabase = await createClient();
    const mailService = await getMailService(supabase);
    const result = await mailService.deleteMessage(messageId);
    
    if (result.success) {
        revalidatePath('/dashboard/mail');
    }
    return result;
}

// Admin / Advanced Features

// Helper to check admin role securely bypassing RLS
async function getRequesterRole(userId: string) {
    const adminClient = await createAdminClient();
    const { data } = await adminClient.from('profiles').select('role').eq('id', userId).single();
    return data?.role;
}

function isAuthorizedAdmin(email: string | undefined, role: string | undefined) {
    return role === 'admin' || role === 'superadmin';
}

export async function getAdminUserProfile(userId: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Ikke logget inn' };

    const role = await getRequesterRole(user.id);
    if (!isAuthorizedAdmin(user.email, role)) {
        return { error: 'Ingen tilgang' };
    }

    const adminClient = await createAdminClient();
    const { data, error } = await adminClient.from('profiles').select('*').eq('id', userId).single();
    
    if (error) return { error: error.message };
    return { data };
}

export async function getUserFolders(userId: string) {
    const supabase = await createClient();
    // Check if admin or owner
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Ikke logget inn' };
    
    const role = await getRequesterRole(user.id);
    const isAdmin = isAuthorizedAdmin(user.email, role);
    
    if (user.id !== userId && !isAdmin) {
        return { error: 'Ingen tilgang' };
    }

    const client = (isAdmin && user.id !== userId) ? createAdminClient() : supabase;
    const mailService = await getMailService(client);
    return await mailService.getFolders(userId);
}

export async function createUserFolder(userId: string, name: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Ikke logget inn' };

    const role = await getRequesterRole(user.id);
    const isAdmin = isAuthorizedAdmin(user.email, role);

    if (user.id !== userId && !isAdmin) {
        return { error: 'Ingen tilgang' };
    }

    const client = (isAdmin && user.id !== userId) ? createAdminClient() : supabase;
    const mailService = await getMailService(client);
    const result = await mailService.createFolder(userId, name);
    
    if (result.data) {
        revalidatePath('/dashboard/mail');
        revalidatePath(`/dashboard/admin/email/${userId}`);
    }
    return result;
}

export async function deleteUserFolder(userId: string, folderId: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Ikke logget inn' };

    const role = await getRequesterRole(user.id);
    const isAdmin = isAuthorizedAdmin(user.email, role);

    if (user.id !== userId && !isAdmin) {
        return { error: 'Ingen tilgang' };
    }

    const client = (isAdmin && user.id !== userId) ? createAdminClient() : supabase;
    const mailService = await getMailService(client);
    const result = await mailService.deleteFolder(userId, folderId);

    if (result.success) {
        revalidatePath('/dashboard/mail');
        revalidatePath(`/dashboard/admin/email/${userId}`);
    }
    return result;
}

export async function getUserSignature(userId: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Ikke logget inn' };

    const role = await getRequesterRole(user.id);
    const isAdmin = isAuthorizedAdmin(user.email, role);

    if (user.id !== userId && !isAdmin) {
        return { error: 'Ingen tilgang' };
    }

    const client = (isAdmin && user.id !== userId) ? createAdminClient() : supabase;
    const mailService = await getMailService(client);
    return await mailService.getSignature(userId);
}

export async function updateUserSignature(userId: string, signature: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Ikke logget inn' };

    const role = await getRequesterRole(user.id);
    const isAdmin = isAuthorizedAdmin(user.email, role);

    if (user.id !== userId && !isAdmin) {
        return { error: 'Ingen tilgang' };
    }

    const client = (isAdmin && user.id !== userId) ? createAdminClient() : supabase;
    const mailService = await getMailService(client);
    const result = await mailService.updateSignature(userId, signature);
    
    if (result.success) {
        revalidatePath('/dashboard/mail');
        revalidatePath(`/dashboard/admin/email/${userId}`);
    }
    return result;
}

export async function getAdminUserInbox(userId: string, folder: string = 'inbox') {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Ikke logget inn' };

    const role = await getRequesterRole(user.id);
    const isAdmin = isAuthorizedAdmin(user.email, role);

    if (!isAdmin) {
        return { error: 'Ingen tilgang' };
    }

    // Use admin client to bypass RLS when fetching target profile and messages
    const adminClient = await createAdminClient();

    // Get target user's alias
    const { data: targetProfile } = await adminClient
        .from('profiles')
        .select('email_alias')
        .eq('id', userId)
        .single();
    
    if (!targetProfile?.email_alias) {
        return { error: 'Bruker har ingen e-postadresse' };
    }

    const mailService = await getMailService(adminClient);
    return await mailService.getInbox(targetProfile.email_alias, folder);
}

export async function adminSendMessage(senderId: string, to: string, subject: string, body: string, attachments: MailAttachment[] = []) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Ikke logget inn' };

    const role = await getRequesterRole(user.id);
    if (!isAuthorizedAdmin(user.email, role)) {
        return { error: 'Ingen tilgang' };
    }

    const adminClient = await createAdminClient();
    
    // Get sender's profile (the user we are managing)
    const { data: senderProfile } = await adminClient
        .from('profiles')
        .select('email_alias, email_enabled')
        .eq('id', senderId)
        .single();

    if (!senderProfile?.email_enabled || !senderProfile?.email_alias) {
        return { error: 'Avsenders e-post er ikke aktivert' };
    }

    const mailService = await getMailService(adminClient);
    const result = await mailService.sendMail(senderProfile.email_alias, to, subject, body, senderId, attachments);

    if (result.error) return { error: result.error };

    revalidatePath(`/dashboard/admin/email/${senderId}`);
    return { success: true };
}

export async function adminDeleteMessage(userId: string, messageId: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'Ikke logget inn' };

    const role = await getRequesterRole(user.id);
    if (!isAuthorizedAdmin(user.email, role)) {
        return { error: 'Ingen tilgang' };
    }

    const adminClient = await createAdminClient();
    const mailService = await getMailService(adminClient);
    
    const result = await mailService.deleteMessage(messageId);
    
    if (result.success) {
        revalidatePath(`/dashboard/admin/email/${userId}`);
    }
    return result;
}
