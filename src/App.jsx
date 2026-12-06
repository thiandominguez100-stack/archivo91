import { useEffect, useMemo, useState } from "react";
import {
  onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut
} from "firebase/auth";
import {
  addDoc, arrayRemove, arrayUnion, collection, doc, limit,
  onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc,
  where
} from "firebase/firestore";
import {
  Compass, Heart, Home, LogOut, MessageCircle, PlusSquare,
  Search, UserRound, X, Send, Sparkles, LoaderCircle
} from "lucide-react";
import { auth, db, isFirebaseConfigured } from "./firebase";

function Avatar({ name = "U", size = "normal" }) {
  const letter = (name || "U").trim().charAt(0).toUpperCase();
  return <div className={"avatar avatar-" + size}>{letter}</div>;
}

function AuthPanel() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "register") {
        const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, "");
        if (cleanUsername.length < 3) throw new Error("El nombre de usuario debe tener al menos 3 caracteres.");
        const existing = await import("firebase/firestore").then(({ getDocs }) =>
          getDocs(query(collection(db, "profiles"), where("username", "==", cleanUsername), limit(1)))
        );
        if (!existing.empty) throw new Error("Ese nombre de usuario ya está ocupado.");
        const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await setDoc(doc(db, "profiles", result.user.uid), {
          uid: result.user.uid,
          email: email.trim().toLowerCase(),
          username: cleanUsername,
          displayName: displayName.trim() || cleanUsername,
          bio: "",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      const messages = {
        "auth/email-already-in-use": "Ese correo ya tiene una cuenta.",
        "auth/invalid-email": "El correo no es válido.",
        "auth/weak-password": "La contraseña debe tener al menos 6 caracteres.",
        "auth/invalid-credential": "Correo o contraseña incorrectos.",
        "auth/too-many-requests": "Demasiados intentos. Prueba más tarde."
      };
      setError(messages[err.code] || err.message || "No se pudo completar la operación.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-screen">
      <section className="auth-card">
        <div className="brand-mark"><Sparkles size={22} /><span>archivo91</span></div>
        <div className="auth-heading">
          <h1>{mode === "login" ? "Vuelve a tu comunidad" : "Crea tu cuenta"}</h1>
          <p>Comparte ideas y mantente al día con las personas que sigues.</p>
        </div>
        <form onSubmit={submit} className="auth-form">
          {mode === "register" && <>
            <label>Nombre de usuario<input value={username} onChange={e => setUsername(e.target.value)} minLength="3" maxLength="24" autoComplete="username" required /></label>
            <label>Nombre visible<input value={displayName} onChange={e => setDisplayName(e.target.value)} maxLength="40" /></label>
          </>}
          <label>Correo electrónico<input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required /></label>
          <label>Contraseña<input type="password" value={password} onChange={e => setPassword(e.target.value)} minLength="6" autoComplete={mode === "login" ? "current-password" : "new-password"} required /></label>
          {error && <p className="error-message">{error}</p>}
          <button className="primary-button" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={17} /> : mode === "login" ? "Iniciar sesión" : "Registrarme"}
          </button>
        </form>
        <div className="auth-switch">
          {mode === "login" ? "¿Todavía no tienes cuenta?" : "¿Ya tienes una cuenta?"}
          <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
            {mode === "login" ? "Crear cuenta" : "Iniciar sesión"}
          </button>
        </div>
      </section>
      <p className="auth-footnote">Archivo91 · Comunidad social</p>
    </main>
  );
}

function SetupScreen() {
  return (
    <main className="setup-screen">
      <div className="setup-card">
        <div className="brand-mark"><Sparkles size={22} /><span>archivo91</span></div>
        <h1>Conecta tu proyecto Firebase</h1>
        <p>La aplicación ya está preparada para Firebase, pero todavía faltan las claves públicas de configuración de tu app web.</p>
        <ol>
          <li>Abre Firebase Console y entra en la configuración del proyecto.</li>
          <li>Registra una aplicación web y copia su configuración.</li>
          <li>Copia <code>.env.example</code> como <code>.env.local</code>.</li>
          <li>Completa las variables <code>VITE_FIREBASE_*</code> y reinicia el servidor.</li>
          <li>Activa Email/Password en Authentication y crea Cloud Firestore.</li>
        </ol>
        <p className="setup-note">No pegues claves privadas ni credenciales de administrador en el frontend. Las claves web de Firebase están diseñadas para usarse en el cliente; la seguridad real depende de las reglas de Firestore.</p>
      </div>
    </main>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState("home");
  const [postText, setPostText] = useState("");
  const [commentText, setCommentText] = useState("");
  const [commentPost, setCommentPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [searchText, setSearchText] = useState("");
  const [people, setPeople] = useState([]);
  const [following, setFollowing] = useState([]);
  const [mobileMenu, setMobileMenu] = useState(false);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, setUser);
  }, []);

  useEffect(() => {
    if (!user || !db) {
      setProfile(null);
      setPosts([]);
      return;
    }
    const profileRef = doc(db, "profiles", user.uid);
    const stopProfile = onSnapshot(profileRef, snap => {
      if (snap.exists()) {
        const data = snap.data();
        setProfile(data);
        setProfileName(data.displayName || "");
        setProfileBio(data.bio || "");
      }
    });
    const postsQuery = query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(60));
    const stopPosts = onSnapshot(postsQuery, snap => {
      setPosts(snap.docs.map(item => ({ id: item.id, ...item.data() })));
    }, err => setNotice("No se pudo cargar el feed: " + err.message));
    const followsQuery = query(collection(db, "follows"), where("followerId", "==", user.uid));
    const stopFollows = onSnapshot(followsQuery, snap => {
      setFollowing(snap.docs.map(item => item.data().followingId));
    });
    return () => { stopProfile(); stopPosts(); stopFollows(); };
  }, [user]);

  useEffect(() => {
    if (!notice) return;
    const handle = window.setTimeout(() => setNotice(""), 3800);
    return () => window.clearTimeout(handle);
  }, [notice]);

  useEffect(() => {
    if (!user || !db || page !== "explore") return;
    const peopleQuery = query(collection(db, "profiles"), limit(50));
    return onSnapshot(peopleQuery, snap => {
      setPeople(snap.docs.map(item => item.data()).filter(person => person.uid !== user.uid));
    });
  }, [user, page]);

  useEffect(() => {
    if (!user || !db || !commentPost) {
      setComments([]);
      return;
    }
    const commentsQuery = query(collection(db, "posts", commentPost.id, "comments"), orderBy("createdAt", "asc"));
    return onSnapshot(commentsQuery, snap => setComments(snap.docs.map(item => ({ id: item.id, ...item.data() }))));
  }, [user, commentPost]);

  const visiblePosts = useMemo(() => {
    if (page === "profile") return posts.filter(post => post.ownerId === user?.uid);
    return posts;
  }, [page, posts, user]);

  const filteredPeople = useMemo(() => {
    const term = searchText.trim().toLowerCase();
    return people.filter(person =>
      !term || (person.username || "").toLowerCase().includes(term) ||
      (person.displayName || "").toLowerCase().includes(term)
    );
  }, [people, searchText]);

  async function publishPost(event) {
    event.preventDefault();
    if (!postText.trim() || !profile) return;
    setBusy(true);
    try {
      await addDoc(collection(db, "posts"), {
        ownerId: user.uid,
        username: profile.username,
        displayName: profile.displayName || profile.username,
        text: postText.trim(),
        likedBy: [],
        createdAt: serverTimestamp()
      });
      setPostText("");
      setNotice("Publicación compartida.");
    } catch (err) {
      setNotice("No se pudo publicar: " + err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleLike(post) {
    try {
      const alreadyLiked = (post.likedBy || []).includes(user.uid);
      await updateDoc(doc(db, "posts", post.id), {
        likedBy: alreadyLiked ? arrayRemove(user.uid) : arrayUnion(user.uid)
      });
    } catch (err) {
      setNotice("No se pudo actualizar el me gusta: " + err.message);
    }
  }

  async function sendComment(event) {
    event.preventDefault();
    if (!commentPost || !commentText.trim()) return;
    try {
      await addDoc(collection(db, "posts", commentPost.id, "comments"), {
        ownerId: user.uid,
        username: profile.username,
        displayName: profile.displayName || profile.username,
        text: commentText.trim(),
        createdAt: serverTimestamp()
      });
      setCommentText("");
    } catch (err) {
      setNotice("No se pudo enviar el comentario: " + err.message);
    }
  }

  async function toggleFollow(targetUid) {
    const followId = user.uid + "_" + targetUid;
    try {
      if (following.includes(targetUid)) {
        const { deleteDoc } = await import("firebase/firestore");
        await deleteDoc(doc(db, "follows", followId));
      } else {
        await setDoc(doc(db, "follows", followId), {
          followerId: user.uid, followingId: targetUid, createdAt: serverTimestamp()
        });
      }
    } catch (err) {
      setNotice("No se pudo actualizar el seguimiento: " + err.message);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    try {
      await updateDoc(doc(db, "profiles", user.uid), {
        displayName: profileName.trim() || profile.username,
        bio: profileBio.trim().slice(0, 160),
        updatedAt: serverTimestamp()
      });
      setNotice("Perfil actualizado.");
      setPage("profile");
    } catch (err) {
      setNotice("No se pudo guardar el perfil: " + err.message);
    }
  }

  if (!isFirebaseConfigured) return <SetupScreen />;
  if (!user) return <AuthPanel />;
  if (!profile) return <main className="loading-screen"><LoaderCircle className="spin" size={25} /><span>Preparando tu espacio...</span></main>;

  const navItems = [
    { id: "home", label: "Inicio", icon: Home },
    { id: "search", label: "Buscar", icon: Search },
    { id: "explore", label: "Explorar", icon: Compass },
    { id: "messages", label: "Mensajes", icon: MessageCircle },
    { id: "create", label: "Crear", icon: PlusSquare },
    { id: "profile", label: "Perfil", icon: UserRound }
  ];

  function choosePage(nextPage) {
    if (nextPage === "create") {
      document.getElementById("create-post")?.scrollIntoView({ behavior: "smooth", block: "center" });
      setPage("home");
    } else if (nextPage === "search") {
      setPage("explore");
      window.setTimeout(() => document.getElementById("people-search")?.focus(), 80);
    } else if (nextPage === "messages") {
      setNotice("La mensajería en tiempo real forma parte de una fase posterior.");
    } else {
      setPage(nextPage);
    }
    setMobileMenu(false);
  }

  return (
    <div className="app-shell">
      <aside className={"sidebar " + (mobileMenu ? "sidebar-open" : "")}>
        <div className="brand-mark side-brand"><Sparkles size={22} /><span>archivo91</span></div>
        <nav className="side-nav">
          {navItems.map(item => {
            const Icon = item.icon;
            return <button key={item.id} className={"nav-item " + ((page === item.id || (item.id === "search" && page === "explore")) ? "active" : "")} onClick={() => choosePage(item.id)}>
              <Icon size={23} strokeWidth={1.8} /><span>{item.label}</span>
            </button>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="signed-user"><Avatar name={profile.username} /><div><strong>{profile.displayName || profile.username}</strong><span>@{profile.username}</span></div></div>
          <button className="nav-item logout" onClick={() => signOut(auth)}><LogOut size={21} /><span>Cerrar sesión</span></button>
        </div>
      </aside>

      <main className="main-column">
        <header className="mobile-header">
          <button className="icon-button" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Abrir menú"><Sparkles size={21} /></button>
          <strong>archivo91</strong>
          <button className="icon-button" onClick={() => choosePage("explore")} aria-label="Explorar"><Search size={21} /></button>
        </header>

        {page === "explore" ? (
          <section className="explore-page">
            <div className="page-heading"><div><span className="eyebrow">DESCUBRIR</span><h1>Encuentra personas</h1><p>Explora la comunidad de Archivo91.</p></div></div>
            <div className="search-box"><Search size={18} /><input id="people-search" placeholder="Buscar por nombre o usuario" value={searchText} onChange={e => setSearchText(e.target.value)} /></div>
            <div className="people-list">
              {filteredPeople.map(person => <div className="person-row" key={person.uid}>
                <Avatar name={person.username} size="large" />
                <div className="person-info"><strong>{person.displayName || person.username}</strong><span>@{person.username}</span></div>
                <button className={following.includes(person.uid) ? "secondary-button" : "follow-button"} onClick={() => toggleFollow(person.uid)}>
                  {following.includes(person.uid) ? "Siguiendo" : "Seguir"}
                </button>
              </div>)}
              {filteredPeople.length === 0 && <div className="empty-state"><Search size={28} /><h3>No encontramos personas</h3><p>Prueba con otro nombre de usuario.</p></div>}
            </div>
          </section>
        ) : page === "settings" ? (
          <section className="profile-edit-page">
            <h1>Editar perfil</h1>
            <form onSubmit={saveProfile} className="profile-form">
              <label>Nombre visible<input value={profileName} onChange={e => setProfileName(e.target.value)} maxLength="40" /></label>
              <label>Presentación<textarea value={profileBio} onChange={e => setProfileBio(e.target.value)} maxLength="160" rows="4" /></label>
              <div className="muted-counter">{profileBio.length}/160</div>
              <button className="primary-button">Guardar cambios</button>
            </form>
          </section>
        ) : (
          <section className="feed-page">
            {page === "home" && <div className="stories-placeholder">
              <div className="story-circle add-story"><span>+</span></div><div className="story-caption">Tu actividad</div>
              <div className="story-note">Las historias con archivos multimedia se añadirán cuando haya almacenamiento de medios compatible con el plan elegido.</div>
            </div>}
            {page === "profile" && <div className="profile-header">
              <Avatar name={profile.username} size="profile" />
              <div className="profile-details">
                <div className="profile-name-line"><h1>{profile.username}</h1><button className="secondary-button" onClick={() => setPage("settings")}>Editar perfil</button></div>
                <div className="profile-stats"><span><strong>{visiblePosts.length}</strong> publicaciones</span><span><strong>{following.length}</strong> siguiendo</span></div>
                <strong>{profile.displayName || profile.username}</strong>
                <p>{profile.bio || "Todavía no has añadido una presentación."}</p>
              </div>
            </div>}

            {page === "home" && <div className="feed-title"><div><span className="eyebrow">TU COMUNIDAD</span><h1>Inicio</h1></div><span className="live-pill"><span /> En vivo</span></div>}

            {page === "home" && <form className="create-card" id="create-post" onSubmit={publishPost}>
              <div className="create-top"><Avatar name={profile.username} /><div><strong>Comparte algo, {profile.displayName || profile.username}</strong><span>Una idea, una actualización o algo que quieras contar.</span></div></div>
              <textarea value={postText} onChange={e => setPostText(e.target.value)} placeholder="¿Qué está pasando?" maxLength="2200" rows="3" />
              <div className="create-footer"><span>{postText.length}/2200 · Solo texto en el plan Spark</span><button className="primary-button compact" disabled={busy || !postText.trim()}>{busy ? "Publicando..." : "Publicar"}</button></div>
            </form>}

            <div className="posts-list">
              {visiblePosts.map(post => {
                const liked = (post.likedBy || []).includes(user.uid);
                return <article className="post-card" key={post.id}>
                  <div className="post-header"><Avatar name={post.username} /><div className="post-author"><strong>{post.displayName || post.username}</strong><span>@{post.username}</span></div><span className="post-date">{post.createdAt?.toDate ? post.createdAt.toDate().toLocaleDateString("es-AR") : "Ahora"}</span></div>
                  <div className="post-content">{post.text}</div>
                  <div className="post-actions">
                    <button className={"post-action " + (liked ? "liked" : "")} onClick={() => toggleLike(post)} aria-label="Me gusta"><Heart size={21} fill={liked ? "currentColor" : "none"} /><span>{(post.likedBy || []).length}</span></button>
                    <button className="post-action" onClick={() => { setCommentPost(post); setCommentText(""); }}><MessageCircle size={21} /><span>Comentar</span></button>
                  </div>
                </article>;
              })}
              {visiblePosts.length === 0 && <div className="empty-state"><Sparkles size={30} /><h3>{page === "profile" ? "Todavía no hay publicaciones" : "Tu feed está esperando"}</h3><p>{page === "profile" ? "Cuando publiques algo, aparecerá aquí." : "Sé la primera persona en compartir una idea."}</p></div>}
            </div>
          </section>
        )}
      </main>

      <aside className="right-rail">
        <div className="rail-profile"><Avatar name={profile.username} size="large" /><div><strong>{profile.displayName || profile.username}</strong><span>@{profile.username}</span></div><button onClick={() => setPage("profile")}>Perfil</button></div>
        <div className="rail-box">
          <div className="rail-heading"><strong>Acerca de Archivo91</strong><Sparkles size={17} /></div>
          <p>Una comunidad social construida con Firebase Authentication y Cloud Firestore.</p>
          <div className="rail-divider" />
          <span className="rail-foot">Primera versión · Plan gratuito</span>
        </div>
        <div className="rail-footer">Información · Ayuda · Privacidad<br />© 2026 Archivo91</div>
      </aside>

      <nav className="mobile-nav">
        {navItems.filter(item => item.id !== "messages").map(item => {
          const Icon = item.icon;
          return <button key={item.id} className={page === item.id ? "active" : ""} onClick={() => choosePage(item.id)} aria-label={item.label}><Icon size={22} /></button>;
        })}
      </nav>

      {commentPost && <div className="modal-backdrop" onClick={() => setCommentPost(null)}>
        <section className="comments-modal" onClick={e => e.stopPropagation()}>
          <header><strong>Comentarios</strong><button className="icon-button" onClick={() => setCommentPost(null)}><X size={20} /></button></header>
          <div className="comment-original"><strong>@{commentPost.username}</strong><p>{commentPost.text}</p></div>
          <div className="comments-list">
            {comments.map(comment => <div className="comment-row" key={comment.id}><Avatar name={comment.username} size="small" /><div><strong>@{comment.username}</strong><p>{comment.text}</p></div></div>)}
            {comments.length === 0 && <div className="comments-empty">Todavía no hay comentarios.</div>}
          </div>
          <form className="comment-form" onSubmit={sendComment}><input value={commentText} onChange={e => setCommentText(e.target.value)} placeholder="Añade un comentario..." maxLength="800" /><button disabled={!commentText.trim()} aria-label="Enviar comentario"><Send size={19} /></button></form>
        </section>
      </div>}

      {notice && <div className="toast-message">{notice}</div>}
    </div>
  );
}

export default App;