import { HUB_MCP_TOOLS } from '@the40thieves/manifest';
import type { PublishedGuide } from '@the40thieves/manifest/publication';
import type { ProjectEntry } from '@the40thieves/schemas';
import { directory, type AtlasId } from './stack.ts';

export type Tool = { name: string; summary?: string; href?: string };
export type AtlasRow = { id: AtlasId; tools: Tool[]; docs: string; verified: number };

// Fallback for servers without an MCPB tool list. Sources in docs/tool-atlas.md.
const inventory: Partial<Record<AtlasId, string>> = {
  'suavecitos-soundboost-ai-toolkit':
    'soundboost_discover_tools audit_audio_loudness_and_release_readiness read_release_metadata_tags write_release_metadata_tags transpose_and_quantize_musical_grid generate_printable_lead_sheet soundboost_upload_and_master soundboost_studio_stems_and_drums soundboost_studio_chords_and_lyrics soundboost_converta_audio soundboost_smart_links soundboost_remove_smart_link soundboost_text_to_audio_and_mv_budget soundboost_auth_status soundboost_oauth_and_vault install_reaper_jsfx_and_scripts list_soundboost_platform_capabilities soundboost_bulk_and_album_mastering soundboost_youtube_and_soundcloud_ingest soundboost_voice_and_prompt_assistant soundboost_music_video_and_shoots_director studio_practice_voicings_and_cloud_shifter soundboost_track_lifecycle_and_telemetry soundboost_delete_tracks soundboost_account_profile_and_billing soundboost_account_and_subscription_changes',
  'agent-graph':
    'describe_surface graph_status list_projects list_sessions get_session card_sessions card_touches file_history pack search get_analytics get_memory brief lessons blame verify_pr handoff discover',
  'alexandria-mcp':
    'library_list_sources library_ask library_search library_read library_index library_ingest library_recommend',
  'audio-forge':
    'forge_deliver forge_ingest_to_reaper forge_audit_audio forge_restore_and_defizz forge_spectral_unmask forge_phase_align forge_vocal_suite forge_music_theory_midi forge_master_distrokid forge_neural_denoise forge_transcribe_midi forge_separate_stems forge_neural_restore forge_vocal_rescue forge_beat_track forge_evaluate_quality forge_daw_inspect forge_daw_bounce forge_f0_track forge_spatial_qc',
  caravanserai: 'send inbox ack ready claim heartbeat transition link',
  codecalc:
    'list_languages list_execution_providers execute_code session_start session_stop session_list session_files session_write_file session_delete_file session_artifacts session_snapshot install_package execute_code_stream trace_execution branch_reachability run_submit run_inspect run_cancel evaluate_expression truth_table z3_check matrix analyze_complexity benchmark compare_execution runtimes_status update_runtimes session_read_file session_run convert_units physical_constants list_units calc_exact compare_threshold percentage percent_change calc_stats percentiles collision_probability data_sizes human_duration epoch_time bits radix_convert float_repr algebraic_equiv symbolic verify_translation compare_edge_cases verify_optimization extract_function',
  'deepmind-math-ds':
    'solve_combinatorics_and_graphs run_funsearch_eval verify_lean4 solve_alphageometry_ddar forecast_timesfm_bigquery search_google_developer_knowledge',
};

export function toolAtlas(
  projects: Pick<ProjectEntry, 'listed' | 'slug' | 'mcpb' | 'url'>[],
  guides: PublishedGuide[],
  history: PublishedGuide[],
  catalogNames: string[] = [],
): AtlasRow[] {
  const previous = new Map(history.map((p) => [p.id, p]));
  return (Object.keys(directory) as AtlasId[])
    .sort((a, b) => directory[a].name.localeCompare(directory[b].name))
    .flatMap((id) => {
      const project = projects.find((p) => p.listed && p.slug === id);
      if (!project) return [];
      const tools = new Map<string, Tool>();
      if (!project.mcpb?.tools?.length)
        for (const name of inventory[id]?.split(' ') ?? []) tools.set(name, { name });
      if (id === 'reliquary-tc') {
        const catalog = guides.find((p) => p.id === 'reliquary-tc/tools/tool-catalog');
        if (catalog) for (const name of catalogNames) tools.set(name, { name, href: catalog.href });
      }
      if (id === 'the40thieves-dev')
        for (const t of HUB_MCP_TOOLS) tools.set(t.name, { name: t.name, summary: t.description });
      for (const t of project.mcpb?.tools ?? [])
        tools.set(t.name, { name: t.name, summary: t.description ?? '' });
      let verified = 0;
      for (const current of guides) {
        if (!current.id.startsWith(id + '/tools/reference/') || current.id.split('/').length !== 4)
          continue;
        const last = previous.get(current.id);
        const matched =
          last &&
          last.revision === current.revision &&
          last.title === current.title &&
          last.href === current.href &&
          last.summary === current.summary;
        const page = matched ? last : current;
        if (matched) verified++;
        const name = page.id.slice(page.id.lastIndexOf('/') + 1);
        tools.set(name, {
          name,
          summary: page.summary.trim() || tools.get(name)?.summary || '',
          href: page.href,
        });
      }
      const docs = guides.find((p) => p.id === id)?.href ?? project.url;
      return [
        {
          id,
          docs,
          verified,
          tools: [...tools.values()].sort((a, b) => a.name.localeCompare(b.name)),
        },
      ];
    });
}
