import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  ChatMessage,
  Conversation,
  GalleryImage,
  UserPreferences,
  UserProfile,
} from '../shared/types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Mandatory startup connection check
export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function signInWithGooglePopup(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutAccount(): Promise<void> {
  await firebaseSignOut(auth);
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

export async function loadOrCreateUserProfile(
  user: User,
  defaults: UserPreferences,
): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: user.uid,
        displayName: String(data.displayName || user.displayName || '').slice(0, 120),
        email: String(data.email || user.email || '').slice(0, 254),
        photoURL: String(data.photoURL || user.photoURL || '').slice(0, 1024),
        language: (data.language || defaults.language) as UserPreferences['language'],
        theme: (data.theme || defaults.theme) as UserPreferences['theme'],
        defaultModel: String(data.defaultModel || defaults.defaultModel).slice(0, 80),
        defaultSearchEnabled: Boolean(data.defaultSearchEnabled),
        defaultImageStyle: (data.defaultImageStyle || defaults.defaultImageStyle) as UserPreferences['defaultImageStyle'],
        defaultImageRatio: (data.defaultImageRatio || defaults.defaultImageRatio) as UserPreferences['defaultImageRatio'],
        saveHistory: data.saveHistory !== false,
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    }

    const payload = {
      uid: user.uid,
      displayName: (user.displayName || 'NOTHING User').slice(0, 120),
      email: (user.email || '').slice(0, 254),
      photoURL: (user.photoURL || '').slice(0, 1024),
      language: defaults.language,
      theme: defaults.theme,
      defaultModel: defaults.defaultModel.slice(0, 80),
      defaultSearchEnabled: defaults.defaultSearchEnabled,
      defaultImageStyle: defaults.defaultImageStyle,
      defaultImageRatio: defaults.defaultImageRatio,
      saveHistory: defaults.saveHistory,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    const now = Date.now();
    return {
      ...payload,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateUserPreferences(
  uid: string,
  prefs: Partial<UserPreferences>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...prefs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserConversations(uid: string): Promise<Conversation[]> {
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, path),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: uid,
        title: String(data.title || 'New Conversation'),
        modelId: String(data.modelId || 'gemini-4-hydrogen'),
        provider: data.provider || 'gemini',
        toolId: data.toolId || 'general',
        pinned: Boolean(data.pinned),
        messageCount: Number(data.messageCount || 0),
        lastMessagePreview: String(data.lastMessagePreview || ''),
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveConversationHeader(
  uid: string,
  conv: Conversation,
  isNew: boolean,
): Promise<void> {
  const path = `users/${uid}/conversations/${conv.id}`;
  try {
    const ref = doc(db, 'users', uid, 'conversations', conv.id);
    if (isNew) {
      await setDoc(ref, {
        id: conv.id,
        ownerId: uid,
        title: conv.title.slice(0, 200) || 'New Conversation',
        modelId: conv.modelId.slice(0, 80),
        provider: conv.provider.slice(0, 40),
        toolId: (conv.toolId || 'general').slice(0, 40),
        pinned: Boolean(conv.pinned),
        messageCount: Math.max(0, Math.min(10000, conv.messageCount)),
        lastMessagePreview: conv.lastMessagePreview.slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: conv.title.slice(0, 200) || 'New Conversation',
        modelId: conv.modelId.slice(0, 80),
        provider: conv.provider.slice(0, 40),
        toolId: (conv.toolId || 'general').slice(0, 40),
        pinned: Boolean(conv.pinned),
        messageCount: Math.max(0, Math.min(10000, conv.messageCount)),
        lastMessagePreview: conv.lastMessagePreview.slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function fetchConversationMessages(
  uid: string,
  conversationId: string,
): Promise<ChatMessage[]> {
  const path = `users/${uid}/conversations/${conversationId}/messages`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: uid,
        role: data.role === 'assistant' ? 'assistant' : 'user',
        content: String(data.content || ''),
        modelId: String(data.modelId || 'gemini-4-hydrogen'),
        provider: data.provider || 'gemini',
        webSearchUsed: Boolean(data.webSearchUsed),
        sources: Array.isArray(data.sources) ? data.sources : [],
        attachments: Array.isArray(data.attachments) ? data.attachments : [],
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMessageDoc(
  uid: string,
  conversationId: string,
  msg: ChatMessage,
  isNew: boolean,
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}/messages/${msg.id}`;
  try {
    const ref = doc(db, 'users', uid, 'conversations', conversationId, 'messages', msg.id);
    const cleanSources = (msg.sources || []).slice(0, 20).map((s) => ({
      title: String(s.title || '').slice(0, 200),
      url: String(s.url || '').slice(0, 500),
      domain: String(s.domain || '').slice(0, 120),
      verified: Boolean(s.verified),
    }));
    const cleanAttachments = (msg.attachments || []).slice(0, 10).map((a) => ({
      id: String(a.id || ''),
      name: String(a.name || '').slice(0, 160),
      mimeType: String(a.mimeType || '').slice(0, 120),
      size: Number(a.size || 0),
    }));
    if (isNew) {
      await setDoc(ref, {
        id: msg.id,
        ownerId: uid,
        role: msg.role,
        content: msg.content.slice(0, 100000),
        modelId: msg.modelId.slice(0, 80),
        provider: msg.provider.slice(0, 40),
        webSearchUsed: Boolean(msg.webSearchUsed),
        sources: cleanSources,
        attachments: cleanAttachments,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        content: msg.content.slice(0, 100000),
        modelId: msg.modelId.slice(0, 80),
        provider: msg.provider.slice(0, 40),
        webSearchUsed: Boolean(msg.webSearchUsed),
        sources: cleanSources,
        attachments: cleanAttachments,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteMessageDoc(
  uid: string,
  conversationId: string,
  messageId: string,
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'conversations', conversationId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteConversationCascade(
  uid: string,
  conversationId: string,
): Promise<void> {
  const msgPath = `users/${uid}/conversations/${conversationId}/messages`;
  const convPath = `users/${uid}/conversations/${conversationId}`;
  try {
    const msgs = await getDocs(query(collection(db, msgPath), limit(200)));
    const batch = writeBatch(db);
    msgs.forEach((m) => batch.delete(m.ref));
    batch.delete(doc(db, convPath));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, convPath);
  }
}

export async function fetchUserGallery(uid: string): Promise<GalleryImage[]> {
  const path = `users/${uid}/gallery`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: uid,
        prompt: String(data.prompt || ''),
        style: data.style || 'Photorealistic',
        aspectRatio: data.aspectRatio || '1:1',
        quality: data.quality || 'standard',
        modelId: String(data.modelId || 'gpt-image-1'),
        imageDataUrl: String(data.imageDataUrl || ''),
        createdAt: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// Helper to keep Firestore gallery docs comfortably below 750KB limit
export async function compressImageDataUrlForFirestore(dataUrl: string): Promise<string> {
  if (dataUrl.length <= 700000) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl.slice(0, 740000));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(dataUrl.slice(0, 740000));
    img.src = dataUrl;
  });
}

export async function saveGalleryImageDoc(uid: string, item: GalleryImage): Promise<void> {
  const path = `users/${uid}/gallery/${item.id}`;
  try {
    const compactDataUrl = await compressImageDataUrlForFirestore(item.imageDataUrl);
    if (compactDataUrl.length > 745000) return;
    await setDoc(doc(db, 'users', uid, 'gallery', item.id), {
      id: item.id,
      ownerId: uid,
      prompt: item.prompt.slice(0, 2000),
      style: item.style.slice(0, 60),
      aspectRatio: item.aspectRatio.slice(0, 20),
      quality: item.quality.slice(0, 20),
      modelId: item.modelId.slice(0, 80),
      imageDataUrl: compactDataUrl,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteGalleryImageDoc(uid: string, imageId: string): Promise<void> {
  const path = `users/${uid}/gallery/${imageId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'gallery', imageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllUserAccountData(uid: string): Promise<void> {
  const convs = await fetchUserConversations(uid);
  for (const conv of convs) {
    await deleteConversationCascade(uid, conv.id);
  }
  const gallery = await fetchUserGallery(uid);
  for (const img of gallery) {
    await deleteGalleryImageDoc(uid, img.id);
  }
  const userPath = `users/${uid}`;
  try {
    await deleteDoc(doc(db, userPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}
