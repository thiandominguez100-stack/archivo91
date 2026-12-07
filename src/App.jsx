import { useEffect, useMemo, useRef, useState } from "react";
import {
  onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider,
  signOut, deleteUser, sendPasswordResetEmail
} from "firebase/auth";
import {
  addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc,
  limit, onSnapshot, orderBy, query, runTransaction, writeBatch,
  serverTimestamp, setDoc, Timestamp, updateDoc, where
} from "firebase/firestore";
import {
  Bell, Bookmark, ChevronLeft, Compass, Heart, Home,
  ImagePlus, LogOut, MessageCircle, MoreHorizontal, PlusSquare,
  Search, Send, Sparkles, Trash2, UserRound, X, LoaderCircle,
  Film, Image as ImageIcon, Camera, ArrowLeft, Users
} from "lucide-react";
import { auth, db, isFirebaseConfigured } from "./firebase";

const MAX_IMAGE_CHARS = 720000;
const STORY_LIFETIME_MS = 24 * 60 * 60 * 1000;

function friendlyError(error) {
  const messages = {
    "auth/email-already-in-use": "Ese correo ya tiene una cuenta.",
    "auth/invalid-email": "El correo no es válido.",
    "auth/weak-password": "La contraseña debe tener al menos 6 caracteres.",
    "auth/invalid-credential": "Correo o contraseña incorrectos.",
    "auth/too-many-requests": "Demasiados intentos. Prueba más tarde.",
    "permission-denied": "Firebase rechazó esta operación. Comprueba las reglas de Firestore.",
    "failed-precondition": "Falta configurar algún índice o requisito de Firestore.",
    "unavailable": "Firebase no está disponible en este momento."
  };
  return messages[error?.code] || error?.message || "Ocurrió un error inesperado.";
}

function postMediaList(post) {
  if (Array.isArray(post?.mediaDataUrls)) return post.mediaDataUrls.filter(Boolean).slice(0, 5);
  return post?.mediaDataUrl ? [post.mediaDataUrl] : [];
}

function PostMedia({ post, className = "" }) {
  const media = postMediaList(post);
  if (!media.length) return null;
  return <div className={"post-media-carousel " + className} aria-label={media.length + " imágenes"}>
    {media.map((src, index) => <div className="post-media-slide" key={index}>
      <img src={src} alt={"Imagen " + (index + 1) + " de la publicación"} loading="lazy" />
      {media.length > 1 && <span className="media-counter">{index + 1}/{media.length}</span>}
    </div>)}
  </div>;
}

function Avatar({ profile, size = "normal" }) {
  const name = profile?.username || profile?.displayName || "U";
  if (profile?.avatarDataUrl) {
    return <img className={"avatar avatar-" + size} src={profile.avatarDataUrl} alt={name} />;
  }
  return <div className={"avatar avatar-" + size}>{name.trim().charAt(0).toUpperCase()}</div>;
}

async function compressImage(file, maxChars = MAX_IMAGE_CHARS) {
  if (!file || !file.type.startsWith("image/")) throw new Error("Selecciona una imagen válida.");
  const bitmap = await createImageBitmap(file);
  const maxDimension = 1280;
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  let width = Math.max(1, Math.round(bitmap.width * scale));
  let height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: false });
  let result = "";
  for (let pass = 0; pass < 7; pass++) {
    canvas.width = width;
    canvas.height = height;
    context.drawImage(bitmap, 0, 0, width, height);
    const quality = Math.max(0.35, 0.78 - pass * 0.07);
    result = canvas.toDataURL("image/jpeg", quality);
    if (result.length <= maxChars) break;
    width = Math.max(320, Math.round(width * 0.82));
    height = Math.max(240, Math.round(height * 0.82));
  }
  bitmap.close();
  if (result.length > maxChars) throw new Error("La imagen sigue siendo demasiado grande después de comprimirla. Prueba con otra.");
  return result;
}

function AuthPanel() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [privateAccount, setPrivateAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentReset, setSentReset] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "register") {
        const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, "");
        if (cleanUsername.length < 3 || cleanUsername.length > 24) {
          throw new Error("El usuario debe tener entre 3 y 24 caracteres (letras, números, punto o guion bajo).");
        }
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        try {
          await runTransaction(db, async transaction => {
            const usernameRef = doc(db, "usernames", cleanUsername);
            const usernameSnap = await transaction.get(usernameRef);
            if (usernameSnap.exists()) throw new Error("Ese nombre de usuario ya está ocupado.");
            transaction.set(usernameRef, { uid: credential.user.uid, username: cleanUsername });
            transaction.set(doc(db, "profiles", credential.user.uid), {
              uid: credential.user.uid,
              username: cleanUsername,
              displayName: displayName.trim() || cleanUsername,
              bio: "",
              avatarDataUrl: "",
              theme: "light",
              isPrivate: privateAccount,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            });
          });
        } catch (profileError) {
          await deleteUser(credential.user).catch(() => {});
          throw profileError;
        }
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) { setError(friendlyError(err)); }
    finally { setBusy(false); }
  }

  async function signInGoogle() {
    setError("");
    setBusy(true);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    setError("");
    if (!email.trim()) { setError("Escribe tu correo electrónico primero."); return; }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSentReset(true);
    } catch (err) { setError(friendlyError(err)); }
  }

  return (
    <main className="auth-screen">
      <section className="auth-card">
        <div className="brand-mark"><Sparkles size={22} /><span>archivo91</span></div>
        <div className="auth-heading"><h1>{mode === "login" ? "Vuelve a tu comunidad" : "Crea tu cuenta"}</h1><p>Comparte momentos, encuentra personas y conversa con tu comunidad.</p></div>
        <form onSubmit={submit} className="auth-form">
          {mode === "register" && <>
            <label>Nombre de usuario<input value={username} onChange={e => setUsername(e.target.value)} minLength="3" maxLength="24" autoComplete="username" required /></label>
            <label>Nombre visible<input value={displayName} onChange={e => setDisplayName(e.target.value)} maxLength="40" /></label>
            <label className="auth-private-option"><input type="checkbox" checked={privateAccount} onChange={e => setPrivateAccount(e.target.checked)} /> Cuenta privada <small>Solo seguidores aprobados podrán ver tus publicaciones.</small></label>
          </>}
          <label>Correo electrónico<input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required /></label>
          <label>Contraseña<input type="password" value={password} onChange={e => setPassword(e.target.value)} minLength="6" autoComplete={mode === "login" ? "current-password" : "new-password"} required /></label>
          {error && <p className="error-message">{error}</p>}
          {sentReset && <p className="success-message">Revisa tu correo para restablecer la contraseña.</p>}
          <button className="primary-button" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : mode === "login" ? "Iniciar sesión" : "Registrarme"}</button>
        </form>
        <button type="button" className="google-button" onClick={signInGoogle} disabled={busy}>
          <span className="google-g">G</span> Continuar con Google
        </button>
        {mode === "login" && <button className="forgot-button" onClick={resetPassword}>¿Olvidaste tu contraseña?</button>}
        <div className="auth-switch">{mode === "login" ? "¿Todavía no tienes cuenta?" : "¿Ya tienes una cuenta?"}<button onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); setSentReset(false); }}>{mode === "login" ? "Crear cuenta" : "Iniciar sesión"}</button></div>
      </section>
      <p className="auth-footnote">Archivo91 · Comunidad social</p>
    </main>
  );
}

function SetupScreen() {
  return (
    <main className="setup-screen"><div className="setup-card">
      <div className="brand-mark"><Sparkles size={22} /><span>archivo91</span></div>
      <h1>Conecta tu proyecto Firebase</h1>
      <p>Faltan los valores públicos de configuración de tu aplicación web Firebase.</p>
      <ol>
        <li>Abre Firebase Console → Configuración del proyecto → Tus apps.</li>
        <li>Registra una aplicación web y copia sus valores de configuración.</li>
        <li>Copia <code>.env.example</code> como <code>.env.local</code>.</li>
        <li>Completa las variables <code>VITE_FIREBASE_*</code> y reinicia el servidor.</li>
        <li>Activa Email/Password en Authentication y crea Cloud Firestore.</li>
        <li>Publica las reglas incluidas en <code>firestore.rules</code>.</li>
      </ol>
      <p className="setup-note">Las claves públicas de la app web Firebase no son contraseñas. No coloques claves privadas ni credenciales de administrador en el frontend.</p>
    </div></main>
  );
}

function MessageThread({ conversation, currentUser, messageText, setMessageText, messageImage, setMessageImage, onPickImage, sendMessage, messageBottom, onStart, onBack, onToggleMute, onMarkUnread, onRenameGroup, onLeaveGroup }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showConversationMenu, setShowConversationMenu] = useState(false);
  useEffect(() => {
    if (!conversation || !db) { setMessages([]); return; }
    if ((conversation.unreadBy || []).includes(currentUser.uid)) {
      updateDoc(doc(db, "conversations", conversation.id), { unreadBy: arrayRemove(currentUser.uid) }).catch(() => {});
    }
    setLoading(true);
    return onSnapshot(
      query(collection(db, "conversations", conversation.id, "messages"), orderBy("createdAt", "asc"), limit(100)),
      snap => { setMessages(snap.docs.map(item => ({ id: item.id, ...item.data() }))); setLoading(false); },
      () => setLoading(false)
    );
  }, [conversation]);
  useEffect(() => { messageBottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  if (!conversation) return <div className="message-empty"><div><MessageCircle size={39} /><h2>Tus mensajes</h2><p>Envía mensajes privados a otras personas de la comunidad.</p><button className="primary-button" onClick={onStart}>Enviar mensaje</button></div></div>;
  const otherId = (conversation.participants || []).find(id => id !== currentUser.uid);
  const other = conversation.participantInfo?.[otherId] || {};
  return (
    <div className="message-thread">
      <header className="message-thread-header">
        <button className="icon-button message-back" onClick={onBack}><ChevronLeft size={21} /></button>
        <div><strong>{conversation.name || other.username || "Conversación"}</strong><small>{conversation.type === "group" ? "Grupo" : "Mensajes privados"}{(conversation.mutedBy || []).includes(currentUser.uid) ? " · Silenciado" : ""}</small></div>
        <div className="conversation-menu-wrap">
          <button className="icon-button" aria-label="Opciones de conversación" onClick={() => setShowConversationMenu(value => !value)}><MoreHorizontal size={21} /></button>
          {showConversationMenu && <div className="conversation-menu">
            <button onClick={() => { onToggleMute(conversation); setShowConversationMenu(false); }}>
              {(conversation.mutedBy || []).includes(currentUser.uid) ? "Activar notificaciones" : "Silenciar conversación"}
            </button>
            <button onClick={() => { onMarkUnread(conversation); setShowConversationMenu(false); }}>Marcar como no leído</button>
            {conversation.type === "group" && <>
              <button onClick={() => { onRenameGroup(conversation); setShowConversationMenu(false); }}>Cambiar nombre del grupo</button>
              <button className="danger-text" onClick={() => { onLeaveGroup(conversation); setShowConversationMenu(false); }}>Salir del grupo</button>
            </>}
          </div>}
        </div>
      </header>
      <div className="message-list">
        {loading && <div className="message-loading">Cargando mensajes...</div>}
        {messages.map(item => <div className={"message-bubble-row " + (item.senderId === currentUser.uid ? "mine" : "")} key={item.id}><div className="message-bubble">
          {item.mediaDataUrl && <img className="message-attachment" src={item.mediaDataUrl} alt="Imagen adjunta" loading="lazy" />}
          {item.text && <div>{item.text}</div>}
          <small>{item.createdAt?.toDate?.().toLocaleTimeString("es-AR", {hour:"2-digit",minute:"2-digit"}) || ""}</small>
        </div></div>)}
        {messages.length === 0 && !loading && <div className="message-loading">Esta conversación está vacía. Envía el primer mensaje.</div>}
        <div ref={messageBottom} />
      </div>
      {messageImage && <div className="message-attachment-preview"><img src={messageImage} alt="Imagen adjunta" /><button type="button" onClick={() => setMessageImage("")}><X size={15} /></button></div>}
      <form className="message-compose" onSubmit={sendMessage}>
        <button type="button" className="icon-button" onClick={onPickImage} aria-label="Adjuntar imagen"><ImagePlus size={19} /></button>
        <input value={messageText} onChange={e => setMessageText(e.target.value)} placeholder="Escribe un mensaje..." maxLength="4000" />
        <button className="primary-button compact" disabled={!messageText.trim() && !messageImage}><Send size={17} /></button>
      </form>
    </div>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [publicPosts, setPublicPosts] = useState([]);
  const [privatePosts, setPrivatePosts] = useState([]);
  const [stories, setStories] = useState([]);
  const [following, setFollowing] = useState([]);
  const [allFollows, setAllFollows] = useState([]);
  const [incomingFollowRequests, setIncomingFollowRequests] = useState([]);
  const [outgoingFollowRequests, setOutgoingFollowRequests] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [savedIds, setSavedIds] = useState([]);
  const [page, setPage] = useState("home");
  const [postText, setPostText] = useState("");
  const [postImages, setPostImages] = useState([]);
  const [storyImage, setStoryImage] = useState("");
  const [commentText, setCommentText] = useState("");
  const [commentPost, setCommentPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [replyTo, setReplyTo] = useState(null);
  const [editingPost, setEditingPost] = useState(null);
  const [editText, setEditText] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [profileAvatar, setProfileAvatar] = useState("");
  const [theme, setTheme] = useState("light");
  const profileBootstrapRef = useRef(false);
  const [searchText, setSearchText] = useState("");
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [activeStory, setActiveStory] = useState(null);
  const [activeConversation, setActiveConversation] = useState(null);
  const [messageText, setMessageText] = useState("");
  const [messageImage, setMessageImage] = useState("");
  const [newMessageTarget, setNewMessageTarget] = useState(null);
  const [groupMode, setGroupMode] = useState(false);
  const [groupSelection, setGroupSelection] = useState([]);
  const [groupName, setGroupName] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [postMenu, setPostMenu] = useState(null);
  const [clock, setClock] = useState(Date.now());
  const postImageInput = useRef(null);
  const storyImageInput = useRef(null);
  const avatarInput = useRef(null);
  const messageImageInput = useRef(null);
  const messageBottom = useRef(null);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, setUser);
  }, []);

  useEffect(() => {
    if (!user || !db) {
      setProfile(null); setPublicPosts([]); setPrivatePosts([]); setProfiles([]); setAllFollows([]);
      return;
    }
    const unsubscribers = [];
    unsubscribers.push(onSnapshot(doc(db, "profiles", user.uid), snap => {
      if (snap.exists()) {
        const data = { uid: snap.id, ...snap.data() };
        setProfile(data); setProfileName(data.displayName || "");
        setProfileBio(data.bio || ""); setProfileAvatar(data.avatarDataUrl || "");
        setTheme(data.theme === "dark" ? "dark" : "light");
      } else if (user.providerData?.some(provider => provider.providerId === "google.com") && !profileBootstrapRef.current) {
        profileBootstrapRef.current = true;
        const base = (user.email || "usuario").split("@")[0].toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 12) || "usuario";
        const username = base + "_" + user.uid.slice(0, 8).toLowerCase();
        runTransaction(db, async transaction => {
          const usernameRef = doc(db, "usernames", username);
          const existing = await transaction.get(usernameRef);
          if (existing.exists()) throw new Error("No se pudo reservar un nombre de usuario.");
          transaction.set(usernameRef, { uid: user.uid, username });
          transaction.set(doc(db, "profiles", user.uid), {
            uid: user.uid, username, displayName: user.displayName || username,
            bio: "", avatarDataUrl: "", theme: "light", isPrivate: false,
            createdAt: serverTimestamp(), updatedAt: serverTimestamp()
          });
        }).catch(err => setNotice("No se pudo crear tu perfil: " + friendlyError(err)))
          .finally(() => { profileBootstrapRef.current = false; });
      }
    }, err => setNotice(friendlyError(err))));
    unsubscribers.push(onSnapshot(query(collection(db, "posts"), where("visibility", "==", "public"), limit(100)),
      snap => setPublicPosts(snap.docs.map(item => ({ id: item.id, ...item.data() }))),
      err => setNotice("No se pudo cargar el feed público: " + friendlyError(err))));
    unsubscribers.push(onSnapshot(query(collection(db, "profiles"), limit(60)), snap =>
      setProfiles(snap.docs.map(item => ({ uid: item.id, ...item.data() })).filter(item => item.uid !== user.uid)),
      err => setNotice(friendlyError(err))));
    unsubscribers.push(onSnapshot(query(collection(db, "follows"), where("followerId", "==", user.uid)),
      snap => setFollowing(snap.docs.map(item => item.data().followingId))));
    unsubscribers.push(onSnapshot(query(collection(db, "followRequests"), where("targetId", "==", user.uid), limit(100)),
      snap => setIncomingFollowRequests(snap.docs.map(item => ({ id: item.id, ...item.data() })).filter(item => item.status === "pending"))));
    unsubscribers.push(onSnapshot(query(collection(db, "followRequests"), where("requesterId", "==", user.uid), limit(100)),
      snap => setOutgoingFollowRequests(snap.docs.map(item => ({ id: item.id, ...item.data() })).filter(item => ["pending", "rejected"].includes(item.status))));
    unsubscribers.push(onSnapshot(query(collection(db, "follows"), limit(500)),
      snap => setAllFollows(snap.docs.map(item => item.data()))));
    unsubscribers.push(onSnapshot(query(collection(db, "stories"), where("expiresAt", ">", Timestamp.now()), orderBy("expiresAt"), limit(80)),
      snap => setStories(snap.docs.map(item => ({ id: item.id, ...item.data() }))),
      err => setNotice("No se pudieron cargar las historias: " + friendlyError(err))));
    unsubscribers.push(onSnapshot(query(collection(db, "notifications"), where("recipientId", "==", user.uid), limit(60)),
      snap => setNotifications(snap.docs.map(item => ({ id: item.id, ...item.data() })).sort((a,b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)))));
    unsubscribers.push(onSnapshot(query(collection(db, "conversations"), where("participants", "array-contains", user.uid), limit(60)),
      snap => setConversations(snap.docs.map(item => ({ id: item.id, ...item.data() })).sort((a,b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0))),
      err => setNotice("No se pudieron cargar los mensajes: " + friendlyError(err))));
    unsubscribers.push(onSnapshot(query(collection(db, "savedPosts"), where("userId", "==", user.uid), limit(100)),
      snap => setSavedIds(snap.docs.map(item => item.data().postId))));
    return () => unsubscribers.forEach(stop => stop());
  }, [user]);

  useEffect(() => {
    if (!user || !db) {
      setPrivatePosts([]);
      return;
    }
    const ownerIds = [...new Set([user.uid, ...following])];
    const chunks = [];
    for (let index = 0; index < ownerIds.length; index += 30) {
      chunks.push(ownerIds.slice(index, index + 30));
    }
    const snapshots = new Map();
    const stops = chunks.map((ids, index) => onSnapshot(
      query(collection(db, "posts"), where("ownerId", "in", ids), limit(100)),
      snap => {
        snapshots.set(index, snap.docs
          .map(item => ({ id: item.id, ...item.data() }))
          .filter(post => post.visibility === "followers"));
        setPrivatePosts([...snapshots.values()].flat());
      },
      err => setNotice("No se pudieron cargar las publicaciones privadas: " + friendlyError(err))
    ));
    return () => stops.forEach(stop => stop());
  }, [user, following]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const handle = window.setTimeout(() => setNotice(""), 4200);
    return () => window.clearTimeout(handle);
  }, [notice]);

  useEffect(() => {
    if (!user || !db || !commentPost) { setComments([]); return; }
    return onSnapshot(query(collection(db, "posts", commentPost.id, "comments"), orderBy("createdAt", "asc"), limit(100)),
      snap => setComments(snap.docs.map(item => ({ id: item.id, ...item.data() }))),
      err => setNotice(friendlyError(err)));
  }, [user, commentPost]);

  const posts = useMemo(() => {
    const merged = new Map();
    [...publicPosts, ...privatePosts].forEach(post => merged.set(post.id, post));
    return [...merged.values()].sort((a,b) =>
      (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
    );
  }, [publicPosts, privatePosts]);
  const ownPosts = useMemo(() => posts.filter(post => post.ownerId === user?.uid), [posts, user]);
  const selectedPosts = useMemo(() => {
    if (!selectedProfile) return ownPosts;
    if (selectedProfile.isPrivate && !following.includes(selectedProfile.uid) && selectedProfile.uid !== user?.uid) return [];
    return posts.filter(post => post.ownerId === selectedProfile.uid);
  }, [posts, selectedProfile, ownPosts, following, user]);
  const filteredPeople = useMemo(() => {
    const term = searchText.trim().toLowerCase();
    return profiles.filter(person => !term || (person.username || "").toLowerCase().includes(term) || (person.displayName || "").toLowerCase().includes(term));
  }, [profiles, searchText]);
  const unreadNotifications = notifications.filter(item => !item.read).length;
  const activeStories = useMemo(() => {
    const recent = stories.filter(item => item.expiresAt?.toMillis?.() > clock);
    const byOwner = new Map();
    for (const story of recent) {
      const old = byOwner.get(story.ownerId);
      if (!old || (story.createdAt?.toMillis?.() || 0) > (old.createdAt?.toMillis?.() || 0)) byOwner.set(story.ownerId, story);
    }
    return [...byOwner.values()].sort((a,b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  }, [stories, clock]);
  const ownStory = activeStories.find(story => story.ownerId === user?.uid);

  async function notify(recipientId, kind, extra = {}) {
    if (!recipientId || recipientId === user.uid) return;
    await addDoc(collection(db, "notifications"), {
      recipientId, actorId: user.uid, actorUsername: profile.username,
      actorDisplayName: profile.displayName || profile.username,
      kind, read: false, createdAt: serverTimestamp(), ...extra
    });
  }

  async function publishPost(event) {
    event.preventDefault();
    if (!postText.trim() && postImages.length === 0) return;
    setBusy(true);
    try {
      await addDoc(collection(db, "posts"), {
        ownerId: user.uid, username: profile.username, displayName: profile.displayName || profile.username,
        text: postText.trim(), mediaDataUrls: postImages,
        visibility: profile.isPrivate ? "followers" : "public",
        likedBy: [], createdAt: serverTimestamp()
      });
      setPostText(""); setPostImages([]); setShowCreate(false); setNotice("Publicación compartida.");
    } catch (err) { setNotice("No se pudo publicar: " + friendlyError(err)); }
    finally { setBusy(false); }
  }

  async function choosePostImages(fileList) {
    const files = Array.from(fileList || []).filter(file => file.type.startsWith("image/"));
    if (!files.length) return;
    if (files.length > 5) setNotice("Puedes añadir hasta 5 imágenes por publicación. Se usarán las primeras 5.");
    const selected = files.slice(0, 5);
    setBusy(true);
    try {
      const perImageBudget = Math.floor(MAX_IMAGE_CHARS / selected.length);
      const compressed = await Promise.all(selected.map(file => compressImage(file, perImageBudget)));
      setPostImages(compressed);
    } catch (err) {
      setNotice(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function chooseStoryImage(file) {
    try { setStoryImage(await compressImage(file, 650000)); setShowCreate(true); }
    catch (err) { setNotice(friendlyError(err)); }
  }

  async function publishStory() {
    if (profile.isPrivate) {
      setNotice("Las historias de cuentas privadas todavía no están disponibles en esta versión.");
      return;
    }
    if (!storyImage) return;
    setBusy(true);
    try {
      await addDoc(collection(db, "stories"), {
        ownerId: user.uid, username: profile.username, displayName: profile.displayName || profile.username,
        mediaDataUrl: storyImage, viewedBy: [user.uid], createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + STORY_LIFETIME_MS)
      });
      setStoryImage(""); setShowCreate(false); setNotice("Historia publicada. Estará visible durante 24 horas.");
    } catch (err) { setNotice("No se pudo publicar la historia: " + friendlyError(err)); }
    finally { setBusy(false); }
  }

  async function toggleLike(post) {
    const alreadyLiked = (post.likedBy || []).includes(user.uid);
    try {
      await updateDoc(doc(db, "posts", post.id), { likedBy: alreadyLiked ? arrayRemove(user.uid) : arrayUnion(user.uid) });
      if (!alreadyLiked) await notify(post.ownerId, "like", { postId: post.id });
    } catch (err) { setNotice("No se pudo actualizar el me gusta: " + friendlyError(err)); }
  }

  async function sendComment(event) {
    event.preventDefault();
    if (!commentPost || !commentText.trim()) return;
    try {
      const commentRef = await addDoc(collection(db, "posts", commentPost.id, "comments"), {
        ownerId: user.uid, username: profile.username, displayName: profile.displayName || profile.username,
        text: commentText.trim(), likedBy: [],
        ...(replyTo ? { parentId: replyTo.id, parentUsername: replyTo.username } : {}),
        createdAt: serverTimestamp()
      });
      await notify(commentPost.ownerId, "comment", { postId: commentPost.id, commentId: commentRef.id });
      setCommentText("");
      setReplyTo(null);
    } catch (err) { setNotice("No se pudo enviar el comentario: " + friendlyError(err)); }
  }

  async function toggleCommentLike(comment) {
    const liked = (comment.likedBy || []).includes(user.uid);
    try {
      await updateDoc(doc(db, "posts", commentPost.id, "comments", comment.id), {
        likedBy: liked ? arrayRemove(user.uid) : arrayUnion(user.uid)
      });
    } catch (err) { setNotice("No se pudo actualizar el me gusta: " + friendlyError(err)); }
  }

  async function savePostEdit(event) {
    event.preventDefault();
    if (!editingPost) return;
    const value = editText.trim();
    if (!value && postMediaList(editingPost).length === 0) {
      setNotice("La publicación debe contener texto o una imagen.");
      return;
    }
    try {
      await updateDoc(doc(db, "posts", editingPost.id), { text: value });
      setEditingPost(null);
      setEditText("");
      setNotice("Publicación actualizada.");
    } catch (err) { setNotice("No se pudo editar: " + friendlyError(err)); }
  }

  async function deletePost(post) {
    if (!window.confirm("¿Eliminar esta publicación?")) return;
    try { await deleteDoc(doc(db, "posts", post.id)); setPostMenu(null); setNotice("Publicación eliminada."); }
    catch (err) { setNotice(friendlyError(err)); }
  }

  async function toggleSave(post) {
    const saveId = user.uid + "_" + post.id;
    try {
      if (savedIds.includes(post.id)) await deleteDoc(doc(db, "savedPosts", saveId));
      else await setDoc(doc(db, "savedPosts", saveId), { userId: user.uid, postId: post.id, createdAt: serverTimestamp() });
    } catch (err) { setNotice(friendlyError(err)); }
  }

  async function toggleFollow(target) {
    const followId = user.uid + "_" + target.uid;
    const requestId = followId;
    try {
      if (following.includes(target.uid)) {
        await deleteDoc(doc(db, "follows", followId));
      } else if (target.isPrivate) {
        const existingRequest = outgoingFollowRequests.find(item => item.id === requestId);
        if (existingRequest?.status === "pending") {
          await deleteDoc(doc(db, "followRequests", requestId));
          setNotice("Solicitud cancelada.");
        } else {
          if (existingRequest?.status === "rejected") {
            await deleteDoc(doc(db, "followRequests", requestId));
          }
          await setDoc(doc(db, "followRequests", requestId), {
            requesterId: user.uid,
            targetId: target.uid,
            status: "pending",
            createdAt: serverTimestamp()
          });
          await notify(target.uid, "follow_request", { requestId });
          setNotice("Solicitud de seguimiento enviada.");
        }
      } else {
        await setDoc(doc(db, "follows", followId), { followerId: user.uid, followingId: target.uid, createdAt: serverTimestamp() });
        await notify(target.uid, "follow");
      }
    } catch (err) { setNotice("No se pudo actualizar el seguimiento: " + friendlyError(err)); }
  }

  async function respondToFollowRequest(request, accept) {
    const followId = request.requesterId + "_" + user.uid;
    try {
      const batch = writeBatch(db);
      if (accept) {
        batch.set(doc(db, "follows", followId), {
          followerId: request.requesterId,
          followingId: user.uid,
          createdAt: serverTimestamp()
        });
      }
      batch.update(doc(db, "followRequests", request.id), {
        status: accept ? "accepted" : "rejected"
      });
      await batch.commit();
      setNotice(accept ? "Solicitud aceptada." : "Solicitud rechazada.");
    } catch (err) { setNotice("No se pudo responder a la solicitud: " + friendlyError(err)); }
  }

  async function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    try {
      await updateDoc(doc(db, "profiles", user.uid), { theme: nextTheme, updatedAt: serverTimestamp() });
    } catch (err) {
      setTheme(theme);
      setNotice("No se pudo guardar el tema: " + friendlyError(err));
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    try {
      await updateDoc(doc(db, "profiles", user.uid), {
        displayName: profileName.trim() || profile.username,
        bio: profileBio.trim().slice(0, 160),
        avatarDataUrl: profileAvatar,
        theme,
        updatedAt: serverTimestamp()
      });
      setSelectedProfile(null); setPage("profile"); setNotice("Perfil actualizado.");
    } catch (err) { setNotice("No se pudo guardar el perfil: " + friendlyError(err)); }
  }

  async function viewStory(story) {
    setActiveStory(story);
    if (!(story.viewedBy || []).includes(user.uid)) {
      try { await updateDoc(doc(db, "stories", story.id), { viewedBy: arrayUnion(user.uid) }); }
      catch (err) { setNotice(friendlyError(err)); }
    }
  }

  async function deleteStory(story) {
    if (story.ownerId !== user.uid) return;
    try { await deleteDoc(doc(db, "stories", story.id)); setActiveStory(null); }
    catch (err) { setNotice(friendlyError(err)); }
  }

  async function markNotificationRead(notification) {
    if (notification.read) return;
    try { await updateDoc(doc(db, "notifications", notification.id), { read: true }); }
    catch (err) { setNotice(friendlyError(err)); }
  }

  async function markAllNotificationsRead() {
    try { await Promise.all(notifications.filter(item => !item.read).map(item => updateDoc(doc(db, "notifications", item.id), { read: true }))); }
    catch (err) { setNotice(friendlyError(err)); }
  }

  async function openConversation(target) {
    setBusy(true);
    try {
      const found = conversations.find(conv => conv.type === "direct" && conv.participants?.length === 2 && conv.participants.includes(target.uid));
      if (found) setActiveConversation(found);
      else {
        const info = {
          [user.uid]: { username: profile.username, displayName: profile.displayName || profile.username },
          [target.uid]: { username: target.username, displayName: target.displayName || target.username }
        };
        const conversationRef = await addDoc(collection(db, "conversations"), {
          type: "direct", participants: [user.uid, target.uid], participantInfo: info,
          createdBy: user.uid, lastMessage: "", mutedBy: [], unreadBy: [],
          updatedAt: serverTimestamp(), createdAt: serverTimestamp()
        });
        setActiveConversation({ id: conversationRef.id, type: "direct", participants: [user.uid, target.uid], participantInfo: info, mutedBy: [], unreadBy: [] });
      }
      setNewMessageTarget(null); setPage("messages");
    } catch (err) { setNotice("No se pudo abrir la conversación: " + friendlyError(err)); }
    finally { setBusy(false); }
  }

  async function createGroup() {
    const participantIds = [...new Set([user.uid, ...groupSelection])];
    if (participantIds.length < 3) {
      setNotice("Selecciona al menos dos personas para crear un grupo.");
      return;
    }
    if (participantIds.length > 10) {
      setNotice("Los grupos admiten hasta 10 participantes.");
      return;
    }
    const info = {
      [user.uid]: { username: profile.username, displayName: profile.displayName || profile.username }
    };
    for (const person of profiles.filter(item => groupSelection.includes(item.uid))) {
      info[person.uid] = { username: person.username, displayName: person.displayName || person.username };
    }
    setBusy(true);
    try {
      const name = groupName.trim().slice(0, 40) || "Nuevo grupo";
      const created = await addDoc(collection(db, "conversations"), {
        type: "group", name, participants: participantIds, participantInfo: info,
        createdBy: user.uid, lastMessage: "", mutedBy: [], unreadBy: [],
        updatedAt: serverTimestamp(), createdAt: serverTimestamp()
      });
      setActiveConversation({ id: created.id, type: "group", name, participants: participantIds, participantInfo: info, mutedBy: [], unreadBy: [] });
      setNewMessageTarget(null);
      setPage("messages");
      setGroupSelection([]);
      setGroupName("");
      setGroupMode(false);
    } catch (err) {
      setNotice("No se pudo crear el grupo: " + friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function chooseMessageImage(file) {
    try {
      setMessageImage(await compressImage(file, 520000));
    } catch (err) {
      setNotice(friendlyError(err));
    }
  }

  async function sendMessage(event) {
    event.preventDefault();
    if (!activeConversation || (!messageText.trim() && !messageImage)) return;
    const value = messageText.trim().slice(0, 4000);
    const image = messageImage;
    setMessageText("");
    setMessageImage("");
    try {
      const messageRef = await addDoc(collection(db, "conversations", activeConversation.id, "messages"), {
        senderId: user.uid, senderUsername: profile.username,
        text: value, mediaDataUrl: image || "", createdAt: serverTimestamp()
      });
      const participants = activeConversation.participants || [];
      const liveConversation = conversations.find(item => item.id === activeConversation.id) || activeConversation;
      const recipients = participants.filter(id => id !== user.uid);
      await updateDoc(doc(db, "conversations", activeConversation.id), {
        lastMessage: (value || (image ? "📷 Foto" : "")).slice(0, 120),
        lastSenderId: user.uid,
        unreadBy: recipients,
        updatedAt: serverTimestamp()
      });
      await Promise.all(recipients
        .filter(recipientId => !(liveConversation.mutedBy || []).includes(recipientId))
        .map(recipientId => notify(recipientId, "message", { conversationId: activeConversation.id, messageId: messageRef.id })
      ));
    } catch (err) {
      setNotice("No se pudo enviar el mensaje: " + friendlyError(err));
      setMessageText(value);
      setMessageImage(image);
    }
  }

  async function toggleMuteConversation(conversation) {
    const muted = (conversation.mutedBy || []).includes(user.uid);
    try {
      await updateDoc(doc(db, "conversations", conversation.id), {
        mutedBy: muted ? arrayRemove(user.uid) : arrayUnion(user.uid)
      });
      setActiveConversation(current => current?.id === conversation.id
        ? { ...current, mutedBy: muted ? (current.mutedBy || []).filter(id => id !== user.uid) : [...(current.mutedBy || []), user.uid] }
        : current);
      setNotice(muted ? "Notificaciones activadas." : "Conversación silenciada.");
    } catch (err) { setNotice(friendlyError(err)); }
  }

  async function markConversationUnread(conversation) {
    try {
      await updateDoc(doc(db, "conversations", conversation.id), {
        unreadBy: arrayUnion(user.uid)
      });
      setActiveConversation(null);
      setNotice("Conversación marcada como no leída.");
    } catch (err) { setNotice(friendlyError(err)); }
  }

  async function renameGroup(conversation) {
    const nextName = window.prompt("Nuevo nombre del grupo:", conversation.name || "Grupo");
    if (nextName === null) return;
    const name = nextName.trim().slice(0, 40);
    if (!name) { setNotice("El nombre del grupo no puede estar vacío."); return; }
    try {
      await updateDoc(doc(db, "conversations", conversation.id), { name });
      setActiveConversation(current => current?.id === conversation.id ? { ...current, name } : current);
      setNotice("Nombre del grupo actualizado.");
    } catch (err) { setNotice(friendlyError(err)); }
  }

  async function leaveGroup(conversation) {
    if (!window.confirm("¿Salir de este grupo? Ya no podrás ver los mensajes nuevos.")) return;
    try {
      await updateDoc(doc(db, "conversations", conversation.id), {
        participants: arrayRemove(user.uid),
        unreadBy: arrayRemove(user.uid),
        mutedBy: arrayRemove(user.uid)
      });
      setActiveConversation(null);
      setNotice("Has salido del grupo.");
    } catch (err) { setNotice(friendlyError(err)); }
  }

  if (!isFirebaseConfigured) return <SetupScreen />;
  if (!user) return <AuthPanel />;
  if (!profile) return <main className="loading-screen"><LoaderCircle className="spin" size={25} /><span>Preparando tu espacio...</span></main>;

  const navItems = [
    { id: "home", label: "Inicio", icon: Home },
    { id: "explore", label: "Explorar", icon: Compass },
    { id: "reels", label: "Reels", icon: Film },
    { id: "messages", label: "Mensajes", icon: MessageCircle },
    { id: "notifications", label: "Notificaciones", icon: Bell },
    { id: "saved", label: "Guardado", icon: Bookmark },
    { id: "profile", label: "Perfil", icon: UserRound }
  ];

  function choosePage(nextPage) {
    setSelectedProfile(null); setActiveStory(null);
    if (nextPage === "messages" && !activeConversation) setNewMessageTarget(null);
    setPage(nextPage); setShowMobileMenu(false);
  }
  function openProfile(person) { setSelectedProfile(person); setPage("profile"); setShowMobileMenu(false); }
  function relativeDate(value) {
    const date = value?.toDate?.();
    if (!date) return "Ahora";
    const diff = Math.max(0, Date.now() - date.getTime());
    if (diff < 60000) return "Ahora";
    if (diff < 3600000) return Math.floor(diff / 60000) + " min";
    if (diff < 86400000) return Math.floor(diff / 3600000) + " h";
    return date.toLocaleDateString("es-AR");
  }

  function PostCard({ post }) {
    const liked = (post.likedBy || []).includes(user.uid);
    const saved = savedIds.includes(post.id);
    const author = post.ownerId === user.uid ? profile : profiles.find(person => person.uid === post.ownerId);
    return <article className="post-card">
      <div className="post-header">
        <button className="avatar-button" onClick={() => author && openProfile(author)}><Avatar profile={author || { username: post.username }} /></button>
        <div className="post-author"><button className="text-link strong" onClick={() => author && openProfile(author)}>{post.username || "usuario"}</button><span>{relativeDate(post.createdAt)}</span></div>
        <div className="post-menu-wrap">
          <button className="icon-button" aria-label="Opciones" onClick={() => setPostMenu(postMenu === post.id ? null : post.id)}><MoreHorizontal size={21} /></button>
          {postMenu === post.id && <div className="post-menu">
            <button onClick={() => toggleSave(post)}><Bookmark size={16} />{saved ? "Quitar de guardados" : "Guardar publicación"}</button>
            {post.ownerId === user.uid && <>
              <button onClick={() => { setEditingPost(post); setEditText(post.text || ""); setPostMenu(null); }}>Editar publicación</button>
              <button className="danger-text" onClick={() => deletePost(post)}><Trash2 size={16} />Eliminar</button>
            </>}
          </div>}
        </div>
      </div>
      <PostMedia post={post} />
      {post.text && <div className="post-content"><button className="text-link strong" onClick={() => author && openProfile(author)}>{post.username}</button>{" "}{post.text}</div>}
      <div className="post-actions">
        <button className={"post-action " + (liked ? "liked" : "")} onClick={() => toggleLike(post)} aria-label="Me gusta"><Heart size={23} fill={liked ? "currentColor" : "none"} /></button>
        <button className="post-action" onClick={() => { setCommentPost(post); setCommentText(""); }} aria-label="Comentar"><MessageCircle size={23} /></button>
        <button className={"post-action save-action " + (saved ? "saved" : "")} onClick={() => toggleSave(post)} aria-label="Guardar"><Bookmark size={22} fill={saved ? "currentColor" : "none"} /></button>
      </div>
      <div className="post-counts">{(post.likedBy || []).length.toLocaleString("es-AR")} Me gusta</div>
      <button className="comment-open" onClick={() => { setCommentPost(post); setCommentText(""); }}>Ver comentarios y añadir uno...</button>
    </article>;
  }

  return <div className={"app-shell " + (theme === "dark" ? "theme-dark" : "")}>
    <aside className={"sidebar " + (showMobileMenu ? "sidebar-open" : "")}>
      <button className="brand-mark side-brand" onClick={() => choosePage("home")}><Sparkles size={22} /><span>archivo91</span></button>
      <nav className="side-nav">{navItems.map(item => {
        const Icon = item.icon;
        return <button key={item.id} className={"nav-item " + (page === item.id ? "active" : "")} onClick={() => choosePage(item.id)}>
          <span className="nav-icon-wrap"><Icon size={23} strokeWidth={1.8} />{item.id === "notifications" && unreadNotifications > 0 && <i className="nav-dot" />}</span><span>{item.label}</span>
        </button>;
      })}<button className="nav-item" onClick={() => setShowCreate(true)}><span className="nav-icon-wrap"><PlusSquare size={23} /></span><span>Crear</span></button></nav>
      <div className="sidebar-bottom">
        <button className="signed-user" onClick={() => choosePage("profile")}><Avatar profile={profile} /><div><strong>{profile.displayName || profile.username}</strong><span>@{profile.username}</span></div></button>
        <button className="nav-item" onClick={toggleTheme}><Sparkles size={21} /><span>{theme === "dark" ? "Modo claro" : "Modo oscuro"}</span></button>
        <button className="nav-item logout" onClick={() => signOut(auth)}><LogOut size={21} /><span>Cerrar sesión</span></button>
      </div>
    </aside>

    <main className="main-column">
      <header className="mobile-header">
        <button className="icon-button" onClick={() => setShowMobileMenu(!showMobileMenu)} aria-label="Abrir menú"><Sparkles size={21} /></button>
        <strong>archivo91</strong>
        <button className="icon-button" onClick={() => choosePage("notifications")} aria-label="Notificaciones"><Bell size={21} />{unreadNotifications > 0 && <i className="mobile-dot" />}</button>
      </header>

      {page === "home" && <section className="feed-page">
        <div className="stories-row">
          <button className="story-tile" onClick={() => profile.isPrivate ? setNotice("Las historias de cuentas privadas todavía no están disponibles.") : (ownStory ? viewStory(ownStory) : storyImageInput.current?.click())}>
            <span className={"story-ring " + (ownStory ? "" : "own-story")}><Avatar profile={profile} size="story" />{!ownStory && <i>+</i>}</span><span>{profile.isPrivate ? "Privada" : "Tu historia"}</span>
          </button>
          {activeStories.filter(story => story.ownerId !== user.uid).map(story => {
            const person = profiles.find(item => item.uid === story.ownerId);
            return <button className="story-tile" key={story.id} onClick={() => viewStory(story)}>
              <span className={"story-ring " + ((story.viewedBy || []).includes(user.uid) ? "story-seen" : "")}><Avatar profile={person || { username: story.username }} size="story" /></span>
              <span>{story.username}</span>
            </button>;
          })}
        </div>
        <div className="feed-layout">
          <div className="posts-list">
            <div className="feed-heading"><h1>Inicio</h1><span>Publicaciones recientes</span></div>
            <div className="quick-create"><Avatar profile={profile} /><button onClick={() => setShowCreate(true)}>Comparte una publicación...</button><button className="quick-image" onClick={() => postImageInput.current?.click()} aria-label="Añadir imagen"><ImagePlus size={21} /></button></div>
            {posts.map(post => <PostCard post={post} key={post.id} />)}
            {posts.length === 0 && <div className="empty-state"><Sparkles size={30} /><h3>Tu feed está esperando</h3><p>Comparte la primera publicación de la comunidad.</p></div>}
          </div>
          <aside className="feed-suggestions">
            <button className="suggestion-me" onClick={() => choosePage("profile")}><Avatar profile={profile} size="large" /><span><strong>{profile.username}</strong><small>{profile.displayName || profile.username}</small></span><b>Tu perfil</b></button>
            <div className="suggestion-title"><strong>Sugerencias para ti</strong><button onClick={() => choosePage("explore")}>Ver todo</button></div>
            {profiles.slice(0, 5).map(person => <div className="suggestion-person" key={person.uid}>
              <button className="avatar-button" onClick={() => openProfile(person)}><Avatar profile={person} /></button>
              <button className="suggestion-name" onClick={() => openProfile(person)}><strong>{person.username}</strong><span>{person.displayName || "Nuevo en Archivo91"}</span></button>
              <button className="follow-mini" onClick={() => toggleFollow(person)}>{following.includes(person.uid) ? "Siguiendo" : "Seguir"}</button>
            </div>)}
            <p className="suggestion-footer">Archivo91 · Comunidad social</p>
          </aside>
        </div>
      </section>}

      {page === "explore" && <section className="explore-page">
        <div className="page-heading"><div><span className="eyebrow">DESCUBRIR</span><h1>Explorar personas</h1><p>Encuentra y sigue otras cuentas de la comunidad.</p></div></div>
        <div className="search-box"><Search size={18} /><input placeholder="Buscar por nombre o usuario" value={searchText} onChange={e => setSearchText(e.target.value)} /></div>
        <div className="people-list">{filteredPeople.map(person => <div className="person-row" key={person.uid}>
          <button className="avatar-button" onClick={() => openProfile(person)}><Avatar profile={person} size="large" /></button>
          <button className="person-info" onClick={() => openProfile(person)}><strong>{person.displayName || person.username}</strong><span>@{person.username}</span><small>{person.bio || "Usuario de Archivo91"}</small></button>
          <button className={following.includes(person.uid) ? "secondary-button" : "follow-button"} onClick={() => toggleFollow(person)}>{following.includes(person.uid) ? "Siguiendo" : "Seguir"}</button>
          <button className="icon-button" title="Enviar mensaje" onClick={() => openConversation(person)}><MessageCircle size={18} /></button>
        </div>)}
        {filteredPeople.length === 0 && <div className="empty-state"><Search size={28} /><h3>No encontramos personas</h3><p>Prueba con otro nombre de usuario.</p></div>}</div>
      </section>}

      {page === "profile" && <section className="profile-page">{(() => {
        const shown = selectedProfile || profile;
        const isOwn = shown.uid === user.uid;
        const followerCount = allFollows.filter(item => item.followingId === shown.uid).length;
        const followingCount = allFollows.filter(item => item.followerId === shown.uid).length;
        return <>
          <div className="profile-header"><Avatar profile={shown} size="profile" /><div className="profile-details">
            <div className="profile-name-line"><h1>{shown.username}</h1>
              {isOwn ? <button className="secondary-button" onClick={() => setPage("settings")}>Editar perfil</button> : <>
                <button className={following.includes(shown.uid) ? "secondary-button" : "follow-button"} onClick={() => toggleFollow(shown)}>{following.includes(shown.uid) ? "Siguiendo" : (outgoingFollowRequests.some(item => item.targetId === shown.uid) ? "Solicitado" : (shown.isPrivate ? "Solicitar" : "Seguir"))}</button>
                <button className="secondary-button" onClick={() => openConversation(shown)}>Mensaje</button>
              </>}
            </div>
            <div className="profile-stats"><span><strong>{selectedPosts.length}</strong> publicaciones</span><span><strong>{followerCount}</strong> seguidores</span><span><strong>{followingCount}</strong> seguidos</span></div>
            <strong>{shown.displayName || shown.username}</strong><p>{shown.bio || "Todavía no ha añadido una presentación."}</p>
          </div></div>
          <div className="profile-tabs"><span className="active-tab"><ImageIcon size={15} /> PUBLICACIONES</span></div>
          {shown.isPrivate && !isOwn && !following.includes(shown.uid) ? <div className="private-profile-notice">
            <div className="private-lock"><UserRound size={25} /></div>
            <h2>Esta cuenta es privada</h2>
            <p>Sigue esta cuenta para ver sus fotos y publicaciones.</p>
            {outgoingFollowRequests.some(item => item.targetId === shown.uid) && <span>Tu solicitud está pendiente de aprobación.</span>}
          </div> : <div className="profile-grid">{selectedPosts.map(post => <button className="profile-grid-item" key={post.id} onClick={() => { setCommentPost(post); setCommentText(""); }}>
            {postMediaList(post).length ? <img src={postMediaList(post)[0]} alt="" loading="lazy" /> : <div className="grid-text-post">{post.text}</div>}
            <span><Heart size={16} fill="white" /> {(post.likedBy || []).length}</span>
          </button>)}{selectedPosts.length === 0 && <div className="empty-state"><ImageIcon size={28} /><h3>Sin publicaciones todavía</h3><p>Cuando se compartan publicaciones, aparecerán aquí.</p></div>}</div>}
        </>;
      })()}</section>}

      {page === "settings" && <section className="profile-edit-page">
        <button className="back-link" onClick={() => setPage("profile")}><ArrowLeft size={16} /> Volver al perfil</button>
        <h1>Editar perfil</h1>
        <form onSubmit={saveProfile} className="profile-form">
          <div className="avatar-edit"><button type="button" onClick={() => avatarInput.current?.click()}><Avatar profile={{ ...profile, avatarDataUrl: profileAvatar }} size="profile" /><span><Camera size={18} /></span></button><div><strong>{profile.username}</strong><small>Elige una foto de perfil pequeña.</small></div></div>
          <label>Nombre visible<input value={profileName} onChange={e => setProfileName(e.target.value)} maxLength="40" /></label>
          <label>Presentación<textarea value={profileBio} onChange={e => setProfileBio(e.target.value)} maxLength="160" rows="4" /></label>
          <div className="muted-counter">{profileBio.length}/160</div>
          <button className="primary-button">Guardar cambios</button>
        </form>
        <p className="storage-note">Las imágenes se comprimen y se guardan dentro de Firestore. Cada archivo tiene un tamaño máximo limitado para respetar las restricciones del plan Spark.</p>
      </section>}

      {page === "messages" && <section className="messages-page"><div className="messages-shell">
        <aside className="conversation-sidebar">
          <div className="messages-heading"><div><h1>Mensajes</h1><span>{profile.username}</span></div><button className="icon-button" onClick={() => { setSearchText(""); setNewMessageTarget({}); }} aria-label="Nuevo mensaje"><PlusSquare size={21} /></button></div>
          {conversations.map(conv => {
            const otherId = (conv.participants || []).find(id => id !== user.uid);
            const info = conv.participantInfo?.[otherId] || {};
            const person = profiles.find(item => item.uid === otherId);
            return <button key={conv.id} className={"conversation-item " + (activeConversation?.id === conv.id ? "selected" : "")} onClick={() => { setActiveConversation(conv); setNewMessageTarget(null); }}>
              <Avatar profile={person || { username: info.username || conv.name || "U" }} size="large" /><span><strong>{conv.name || info.username || person?.username || "Conversación"}</strong><small>{(conv.mutedBy || []).includes(user.uid) ? "Silenciado · " : ""}{conv.lastMessage || "Inicia una conversación"}</small></span>
              {(conv.unreadBy || []).includes(user.uid) && <i className="conversation-unread-dot" />}
            </button>;
          })}
          {conversations.length === 0 && <div className="conversation-empty">Todavía no hay conversaciones. Inicia un chat desde Explorar.</div>}
        </aside>
        <MessageThread key={activeConversation?.id || "empty"} conversation={conversations.find(item => item.id === activeConversation?.id) || activeConversation} currentUser={user} messageText={messageText} setMessageText={setMessageText} messageImage={messageImage} setMessageImage={setMessageImage} onPickImage={() => messageImageInput.current?.click()} sendMessage={sendMessage} messageBottom={messageBottom} onStart={() => { setSearchText(""); setNewMessageTarget({}); }} onBack={() => setActiveConversation(null)} onToggleMute={toggleMuteConversation} onMarkUnread={markConversationUnread} onRenameGroup={renameGroup} onLeaveGroup={leaveGroup} />
      </div></section>}

      {page === "notifications" && <section className="notifications-page">
        <div className="page-heading"><div><span className="eyebrow">ACTIVIDAD</span><h1>Notificaciones</h1><p>Me gusta, comentarios, nuevos seguidores y mensajes.</p></div><button className="secondary-button" onClick={markAllNotificationsRead}>Marcar todo como leído</button></div>
        {incomingFollowRequests.length > 0 && <div className="follow-requests-panel">
          <h2>Solicitudes de seguimiento</h2>
          {incomingFollowRequests.map(request => {
            const sender = profiles.find(person => person.uid === request.requesterId) || { username: request.requesterId.slice(0, 10) };
            return <div className="follow-request-row" key={request.id}>
              <Avatar profile={sender} />
              <div><strong>{sender.username}</strong><small>Quiere seguirte</small></div>
              <button className="primary-button compact" onClick={() => respondToFollowRequest(request, true)}>Aceptar</button>
              <button className="secondary-button" onClick={() => respondToFollowRequest(request, false)}>Rechazar</button>
            </div>;
          })}
        </div>}
        <div className="notifications-list">{notifications.map(item => <button className={"notification-row " + (!item.read ? "unread" : "")} key={item.id} onClick={() => {
          markNotificationRead(item);
          if (item.postId) { const found = posts.find(post => post.id === item.postId); if (found) setCommentPost(found); }
          if (item.conversationId) { const found = conversations.find(conv => conv.id === item.conversationId); if (found) { setActiveConversation(found); setPage("messages"); } }
        }}>
          <Avatar profile={profiles.find(person => person.uid === item.actorId) || { username: item.actorUsername }} />
          <span><strong>{item.actorUsername || "Alguien"}</strong> {item.kind === "like" ? "indicó que le gusta tu publicación." : item.kind === "comment" ? "comentó en tu publicación." : item.kind === "follow" ? "empezó a seguirte." : item.kind === "follow_request" ? "solicitó seguirte." : "te envió un mensaje."}<small>{relativeDate(item.createdAt)}</small></span>
          {!item.read && <i />}
        </button>)}{notifications.length === 0 && <div className="empty-state"><Bell size={28} /><h3>Todo está tranquilo</h3><p>Cuando alguien interactúe contigo, verás aquí su actividad.</p></div>}</div>
      </section>}

      {page === "saved" && <section className="profile-page">
        <div className="page-heading"><div><span className="eyebrow">COLECCIÓN PERSONAL</span><h1>Guardado</h1><p>Publicaciones que guardaste para volver a verlas.</p></div></div>
        <div className="profile-grid">{posts.filter(post => savedIds.includes(post.id)).map(post => <button className="profile-grid-item" key={post.id} onClick={() => { setCommentPost(post); setCommentText(""); }}>
          {postMediaList(post).length ? <img src={postMediaList(post)[0]} alt="" /> : <div className="grid-text-post">{post.text}</div>}
        </button>)}{savedIds.length === 0 && <div className="empty-state"><Bookmark size={28} /><h3>No has guardado publicaciones</h3><p>Usa el icono de marcador en cualquier publicación.</p></div>}</div>
      </section>}

      {page === "reels" && <section className="reels-page">
        <div className="page-heading"><div><span className="eyebrow">VÍDEOS CORTOS</span><h1>Reels</h1><p>Vídeos verticales de la comunidad.</p></div></div>
        <div className="reels-unavailable"><Film size={38} /><h2>Reels de vídeo no disponibles en Spark</h2><p>La carga y reproducción de vídeo requiere almacenamiento de archivos. Cloud Storage for Firebase necesita el plan Blaze. Esta versión no utiliza servicios externos ni activa cobros.</p><p>Puedes publicar imágenes y texto en el feed y compartir historias de imagen de tamaño limitado.</p></div>
      </section>}
    </main>

    <aside className="right-rail">
      <button className="rail-profile" onClick={() => choosePage("profile")}><Avatar profile={profile} size="large" /><span><strong>{profile.username}</strong><small>{profile.displayName || profile.username}</small></span><b>Ver perfil</b></button>
      <div className="rail-box"><div className="rail-heading"><strong>Sugerencias para ti</strong><button onClick={() => choosePage("explore")}>Ver todo</button></div>
        {profiles.slice(0, 4).map(person => <div className="rail-suggestion" key={person.uid}><Avatar profile={person} /><button onClick={() => openProfile(person)}><strong>{person.username}</strong><small>{person.displayName || "Nuevo en Archivo91"}</small></button><button className="follow-mini" onClick={() => toggleFollow(person)}>{following.includes(person.uid) ? "Siguiendo" : "Seguir"}</button></div>)}
        {profiles.length === 0 && <p>Cuando haya más personas, las sugerencias aparecerán aquí.</p>}
      </div>
      <p className="rail-footer">Acerca de · Ayuda · Privacidad<br />Archivo91 no está afiliado con Instagram o Meta.<br />© 2026 Archivo91</p>
    </aside>

    <nav className="mobile-nav">{[navItems[0], navItems[1], navItems[2], navItems[3], navItems[4], navItems[6]].map(item => {
      const Icon = item.icon;
      return <button key={item.id} className={page === item.id ? "active" : ""} onClick={() => choosePage(item.id)} aria-label={item.label}><Icon size={22} />{item.id === "notifications" && unreadNotifications > 0 && <i />}</button>;
    })}</nav>

    <input ref={postImageInput} className="hidden-input" type="file" accept="image/*" multiple onChange={e => { if (e.target.files?.length) choosePostImages(e.target.files); e.target.value = ""; setShowCreate(true); }} />
    <input ref={storyImageInput} className="hidden-input" type="file" accept="image/*" onChange={e => { if (e.target.files?.[0]) chooseStoryImage(e.target.files[0]); e.target.value = ""; }} />
    <input ref={avatarInput} className="hidden-input" type="file" accept="image/*" onChange={async e => { try { if (e.target.files?.[0]) setProfileAvatar(await compressImage(e.target.files[0], 350000)); } catch (err) { setNotice(friendlyError(err)); } e.target.value = ""; }} />
    <input ref={messageImageInput} className="hidden-input" type="file" accept="image/*" onChange={e => { if (e.target.files?.[0]) chooseMessageImage(e.target.files[0]); e.target.value = ""; }} />

    {showCreate && <div className="modal-backdrop" onClick={() => { setShowCreate(false); setPostImages([]); setStoryImage(""); }}>
      <section className="create-modal" onClick={e => e.stopPropagation()}>
        <header><button className="icon-button" onClick={() => { setShowCreate(false); setPostImages([]); setStoryImage(""); }}><X size={20} /></button><strong>Crear</strong><span /></header>
        {storyImage ? <div className="create-story-preview"><img src={storyImage} alt="Vista previa de historia" /><p>Tu historia desaparecerá después de 24 horas.</p><button className="primary-button" onClick={publishStory} disabled={busy}>{busy ? "Publicando..." : "Compartir historia"}</button></div> : <form className="create-form" onSubmit={publishPost}>
          <div className="create-user"><Avatar profile={profile} /><strong>{profile.username}</strong></div>
          <textarea value={postText} onChange={e => setPostText(e.target.value)} placeholder="Escribe un pie de foto..." rows="5" maxLength="2200" />
          {postImages.length > 0 && <div className="post-images-preview">{postImages.map((src, index) => <div className="post-image-preview" key={index}><img src={src} alt={"Vista previa " + (index + 1)} /><button type="button" className="remove-preview" onClick={() => setPostImages(items => items.filter((_, i) => i !== index))}><X size={17} /></button></div>)}</div>}
          <div className="create-modal-tools"><button type="button" onClick={() => postImageInput.current?.click()}><ImagePlus size={20} /> Añadir foto</button><span>{postText.length}/2200 · {postImages.length}/5 imágenes</span></div>
          <button className="primary-button" disabled={busy || (!postText.trim() && postImages.length === 0)}>{busy ? "Publicando..." : "Compartir"}</button>
        </form>}
        {!profile.isPrivate && <div className="story-create-link"><button onClick={() => storyImageInput.current?.click()}><Camera size={17} /> Crear historia con foto</button></div>}
      </section>
    </div>}

    {activeStory && <div className="story-viewer-backdrop" onClick={() => setActiveStory(null)}>
      <button className="story-close" onClick={() => setActiveStory(null)}><X size={23} /></button>
      <div className="story-viewer" onClick={e => e.stopPropagation()}>
        <div className="story-viewer-top"><Avatar profile={profiles.find(item => item.uid === activeStory.ownerId) || profile} size="small" /><strong>{activeStory.username}</strong><span>{relativeDate(activeStory.createdAt)}</span>{activeStory.ownerId === user.uid && <button onClick={() => deleteStory(activeStory)}><Trash2 size={17} /></button>}</div>
        <img src={activeStory.mediaDataUrl} alt="Historia" />
        <div className="story-view-count">{(activeStory.viewedBy || []).length} visualizaciones</div>
      </div>
    </div>}

    {commentPost && <div className="modal-backdrop" onClick={() => setCommentPost(null)}>
      <section className="comments-modal" onClick={e => e.stopPropagation()}>
        <header><strong>Comentarios</strong><button className="icon-button" onClick={() => setCommentPost(null)}><X size={20} /></button></header>
        <PostMedia post={commentPost} />
        <div className="comment-original"><strong>@{commentPost.username}</strong><p>{commentPost.text}</p></div>
        <div className="comments-list">{comments.map(comment => {
          const liked = (comment.likedBy || []).includes(user.uid);
          return <div className={"comment-row " + (comment.parentId ? "reply-comment" : "")} key={comment.id}>
            <Avatar profile={profiles.find(item => item.uid === comment.ownerId) || { username: comment.username }} size="small" />
            <div className="comment-main"><strong>@{comment.username}</strong>
              {comment.parentUsername && <small className="reply-context">En respuesta a @{comment.parentUsername}</small>}
              <p>{comment.text}</p>
              <div className="comment-meta">
                <button onClick={() => setReplyTo(comment)}>Responder</button>
                <button className={liked ? "comment-liked" : ""} onClick={() => toggleCommentLike(comment)}><Heart size={13} fill={liked ? "currentColor" : "none"} /> {(comment.likedBy || []).length}</button>
              </div>
            </div>
            {comment.ownerId === user.uid && <button className="icon-button" onClick={() => deleteDoc(doc(db, "posts", commentPost.id, "comments", comment.id)).catch(err => setNotice(friendlyError(err)))}><Trash2 size={15} /></button>}
          </div>;
        })}{comments.length === 0 && <div className="comments-empty">Todavía no hay comentarios.</div>}</div>
        {replyTo && <div className="replying-to">Respondiendo a @{replyTo.username}<button onClick={() => setReplyTo(null)}><X size={13} /></button></div>}
        <form className="comment-form" onSubmit={sendComment}><input value={commentText} onChange={e => setCommentText(e.target.value)} placeholder={replyTo ? "Escribe una respuesta..." : "Añade un comentario..."} maxLength="800" /><button disabled={!commentText.trim()} aria-label="Enviar comentario"><Send size={19} /></button></form>
      </section>
    </div>}

    {editingPost && <div className="modal-backdrop" onClick={() => setEditingPost(null)}>
      <section className="edit-post-modal" onClick={e => e.stopPropagation()}>
        <header><strong>Editar publicación</strong><button className="icon-button" onClick={() => setEditingPost(null)}><X size={20} /></button></header>
        <form onSubmit={savePostEdit}>
          <PostMedia post={editingPost} />
          <textarea value={editText} onChange={e => setEditText(e.target.value)} maxLength="2200" rows="6" placeholder="Escribe algo..." />
          <div className="edit-post-actions"><span>{editText.length}/2200</span><button className="primary-button">Guardar cambios</button></div>
        </form>
      </section>
    </div>}

    {newMessageTarget && <div className="modal-backdrop" onClick={() => { setNewMessageTarget(null); setGroupMode(false); setGroupSelection([]); }}>
      <section className="new-message-modal" onClick={e => e.stopPropagation()}>
        <header><strong>{groupMode ? "Crear grupo" : "Nuevo mensaje"}</strong><button className="icon-button" onClick={() => { setNewMessageTarget(null); setGroupMode(false); setGroupSelection([]); }}><X size={20} /></button></header>
        {!groupMode ? <>
          <button className="group-create-toggle" onClick={() => { setGroupMode(true); setSearchText(""); }}><Users size={17} /> Crear conversación grupal</button>
          <div className="search-box"><Search size={18} /><input autoFocus placeholder="Busca a quién escribir" value={searchText} onChange={e => setSearchText(e.target.value)} /></div>
          <div className="people-list">{filteredPeople.map(person => <button className="person-row" key={person.uid} onClick={() => openConversation(person)}>
            <Avatar profile={person} /><span className="person-info"><strong>{person.displayName || person.username}</strong><small>@{person.username}</small></span><MessageCircle size={18} />
          </button>)}</div>
        </> : <>
          <div className="group-form">
            <label>Nombre del grupo<input value={groupName} onChange={e => setGroupName(e.target.value)} maxLength="40" placeholder="Ej. Amigos" /></label>
            <p>Selecciona entre 2 y 9 personas además de ti.</p>
            <div className="people-list group-people-list">{filteredPeople.map(person => {
              const selected = groupSelection.includes(person.uid);
              return <button className={"person-row " + (selected ? "person-selected" : "")} key={person.uid} onClick={() => setGroupSelection(old => selected ? old.filter(id => id !== person.uid) : old.length < 9 ? [...old, person.uid] : old)}>
                <Avatar profile={person} /><span className="person-info"><strong>{person.displayName || person.username}</strong><small>@{person.username}</small></span><span className={"group-check " + (selected ? "checked" : "")}>{selected ? "✓" : ""}</span>
              </button>;
            })}</div>
            <div className="group-actions"><button className="secondary-button" onClick={() => { setGroupMode(false); setGroupSelection([]); }}>Cancelar</button><button className="primary-button" disabled={busy || groupSelection.length < 2} onClick={createGroup}>{busy ? "Creando..." : "Crear grupo"}</button></div>
          </div>
        </>}
      </section>
    </div>}

    {notice && <div className="toast-message">{notice}</div>}
  </div>;
}

export default App;