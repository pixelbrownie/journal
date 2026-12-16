export function createCloudAdapter(supabaseUrl, supabaseKey) {
  const supabaseLib = window.supabase;
  if (!supabaseLib?.createClient) {
    throw new Error('Supabase client library failed to load.');
  }
  const supabase = supabaseLib.createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  function mapUser(authUser) {
    if (!authUser) return null;
    const displayName =
      authUser.user_metadata?.display_name ||
      authUser.email?.split('@')[0] ||
      'Reader';
    return {
      id: authUser.id,
      email: authUser.email,
      displayName,
    };
  }

  async function loadAllData(authUser, fallbackSeedJournals = []) {
    const userId = authUser.id;
    const { data: journalRows, error: jErr } = await supabase
      .from('user_journals')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });

    if (jErr) throw jErr;

    if (!journalRows || journalRows.length === 0) {
      await seedJournals(userId, fallbackSeedJournals);
      return loadAllData(authUser, []);
    }

    const { data: pageRows, error: pErr } = await supabase
      .from('journal_pages')
      .select('*')
      .order('page_number', { ascending: true });

    if (pErr) throw pErr;

    const pagesByJournal = new Map();
    for (const p of pageRows || []) {
      if (!pagesByJournal.has(p.journal_id)) pagesByJournal.set(p.journal_id, []);
      pagesByJournal.get(p.journal_id).push({
        pageNumber: p.page_number,
        title: p.title,
        dateLabel: p.date_label,
        content: p.content,
        updatedAt: p.updated_at,
      });
    }

    const journals = journalRows.map((j) => ({
      id: j.id,
      title: j.title,
      subtitle: j.subtitle,
      themeId: j.theme_id,
      motif: j.motif,
      paperStyle: j.paper_style,
      activeFont: j.active_font,
      inkColor: j.ink_color,
      fontSize: j.font_size,
      stickers: Array.isArray(j.stickers) ? j.stickers : [],
      sortOrder: j.sort_order,
      updatedAt: j.updated_at,
      pages: pagesByJournal.get(j.id) || [],
    }));

    const { data: fontRows, error: fErr } = await supabase
      .from('custom_fonts')
      .select('*')
      .order('created_at', { ascending: false });

    if (fErr) throw fErr;

    const customFonts = (fontRows || []).map((f) => ({
      id: f.id,
      familyName: f.family_name,
      displayName: f.display_name,
      fileName: f.file_name,
      mimeType: f.mime_type,
      dataUrl: `data:${f.mime_type};base64,${f.font_data_base64}`,
      createdAt: f.created_at,
    }));

    return {
      authenticated: true,
      user: mapUser(authUser),
      journals,
      customFonts,
    };
  }

  async function seedJournals(userId, journalsToSeed) {
    for (let i = 0; i < journalsToSeed.length; i += 1) {
      const item = journalsToSeed[i];
      const { data: inserted, error: insErr } = await supabase
        .from('user_journals')
        .insert({
          user_id: userId,
          title: item.title,
          subtitle: item.subtitle || '',
          theme_id: item.themeId || 'magenta',
          motif: item.motif || 'morning',
          paper_style: item.paperStyle || 'ruled',
          active_font: item.activeFont || 'Caveat',
          ink_color: item.inkColor || '#141414',
          font_size: item.fontSize || 'md',
          stickers: item.stickers || [],
          sort_order: i,
        })
        .select('id')
        .single();

      if (insErr) throw insErr;

      const pagesPayload = (item.pages || []).map((p) => ({
        journal_id: inserted.id,
        user_id: userId,
        page_number: p.pageNumber,
        title: p.title || '',
        date_label: p.dateLabel || '',
        content: p.content || '',
      }));

      if (pagesPayload.length > 0) {
        const { error: pageErr } = await supabase
          .from('journal_pages')
          .insert(pagesPayload);
        if (pageErr) throw pageErr;
      }
    }
  }

  return {
    mode: 'supabase',
    async getSessionData(fallbackSeedJournals) {
      const { data: sessionData } = await supabase.auth.getSession();
      const authUser = sessionData?.session?.user;
      if (!authUser) return { authenticated: false };
      return loadAllData(authUser, fallbackSeedJournals);
    },

    async register({ email, password, displayName, draftJournals }) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName },
        },
      });
      if (error) throw error;
      if (!data.session) {
        return {
          needsEmailConfirmation: true,
          message: `Confirmation link sent to ${email}. Confirm your email, then sign in.`,
        };
      }
      return loadAllData(data.session.user, draftJournals);
    },

    async login({ email, password, fallbackSeedJournals }) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      return loadAllData(data.user, fallbackSeedJournals);
    },

    async signInWithGoogle() {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) throw error;
    },

    onAuthChange(cb) {
      return supabase.auth.onAuthStateChange((event, session) => {
        cb(event, session);
      });
    },

    async logout() {
      await supabase.auth.signOut();
    },

    async createJournal(journal, sortOrder) {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id;
      if (!userId) throw new Error('Not signed in');

      const { data: inserted, error } = await supabase
        .from('user_journals')
        .insert({
          user_id: userId,
          title: journal.title,
          subtitle: journal.subtitle,
          theme_id: journal.themeId,
          motif: journal.motif,
          paper_style: journal.paperStyle,
          active_font: journal.activeFont,
          ink_color: journal.inkColor,
          font_size: journal.fontSize,
          stickers: journal.stickers,
          sort_order: sortOrder,
        })
        .select('*')
        .single();

      if (error) throw error;

      const pagesPayload = journal.pages.map((p) => ({
        journal_id: inserted.id,
        user_id: userId,
        page_number: p.pageNumber,
        title: p.title || '',
        date_label: p.dateLabel || '',
        content: p.content || '',
      }));

      const { error: pErr } = await supabase.from('journal_pages').insert(pagesPayload);
      if (pErr) throw pErr;

      return { ...journal, id: inserted.id };
    },

    async updateJournalMeta(journal) {
      const { error } = await supabase
        .from('user_journals')
        .update({
          title: journal.title,
          subtitle: journal.subtitle,
          theme_id: journal.themeId,
          motif: journal.motif,
          paper_style: journal.paperStyle,
          active_font: journal.activeFont,
          ink_color: journal.inkColor,
          font_size: journal.fontSize,
          stickers: journal.stickers,
          updated_at: new Date().toISOString(),
        })
        .eq('id', journal.id);
      if (error) throw error;
    },

    async upsertPage(journalId, page) {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id;
      if (!userId) throw new Error('Not signed in');

      const { error } = await supabase.from('journal_pages').upsert(
        {
          journal_id: journalId,
          user_id: userId,
          page_number: page.pageNumber,
          title: page.title || '',
          date_label: page.dateLabel || '',
          content: page.content || '',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'journal_id,page_number' }
      );
      if (error) throw error;
    },

    async upsertPagesBatch(journalId, pages) {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id;
      if (!userId) throw new Error('Not signed in');

      const rows = pages.map((p) => ({
        journal_id: journalId,
        user_id: userId,
        page_number: p.pageNumber,
        title: p.title || '',
        date_label: p.dateLabel || '',
        content: p.content || '',
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase
        .from('journal_pages')
        .upsert(rows, { onConflict: 'journal_id,page_number' });
      if (error) throw error;
    },

    async uploadFont({ fileName, displayName, mimeType, dataUrl }) {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id;
      if (!userId) throw new Error('Not signed in');

      const base64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
      const cleanMime = mimeType || 'font/ttf';
      const familyName = `UserFont_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const { data, error } = await supabase
        .from('custom_fonts')
        .insert({
          user_id: userId,
          family_name: familyName,
          display_name: displayName,
          file_name: fileName,
          mime_type: cleanMime,
          font_data_base64: base64,
        })
        .select('*')
        .single();

      if (error) throw error;
      return {
        id: data.id,
        familyName: data.family_name,
        displayName: data.display_name,
        fileName: data.file_name,
        mimeType: data.mime_type,
        dataUrl: `data:${data.mime_type};base64,${data.font_data_base64}`,
        createdAt: data.created_at,
      };
    },

    async deleteFont(fontId) {
      const { error } = await supabase.from('custom_fonts').delete().eq('id', fontId);
      if (error) throw error;
    },
  };
}
