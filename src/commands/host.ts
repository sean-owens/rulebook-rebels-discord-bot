import { ChatInputCommandInteraction, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { loadGameNights } from '../utils/storage';
import { ALL_REPOST_TARGETS, REPOST_TARGET_LABELS, RepostTarget, repostPin } from '../utils/repostPins';
import {
  handleCreate as handleEventCreate,
  handleEdit as handleEventEdit,
  handleCancel as handleEventCancel,
  handleArchiveOld as handleEventArchive,
  handlePrivacy as handleEventPrivacy,
  handleSetGreeters as handleEventSetGreeters,
  handleFacebookEventLink as handleEventFacebookEvent,
} from './gamenight';
import { handleHostGameCancel } from './game';
import { handleUnrequest as handleLibraryUnrequest } from './library';
import { handleHostChallengePoints } from './boardgamechallenge';

export const data = new SlashCommandBuilder()
  .setName('host')
  .setDescription('Host-level commands for managing events and game nights')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageEvents)
  // ── event group ───────────────────────────────────────────────────────────────
  .addSubcommandGroup((group) =>
    group
      .setName('event')
      .setDescription('Event management')
      .addSubcommand((sub) =>
        sub
          .setName('create')
          .setDescription('Schedule a new game night')
          .addStringOption((opt) =>
            opt
              .setName('title')
              .setDescription('Short event name (e.g. "Board Game Bash") — used in the channel name and posts')
              .setRequired(true),
          )
          .addStringOption((opt) =>
            opt
              .setName('date')
              .setDescription('Date (e.g. "August 22" or "aug 22")')
              .setRequired(true),
          )
          .addStringOption((opt) =>
            opt
              .setName('time')
              .setDescription('Start time (e.g. "7pm" or "7:00 PM")')
              .setRequired(true),
          )
          .addStringOption((opt) =>
            opt
              .setName('end_time')
              .setDescription('End time (e.g. "10pm") — uses server default if omitted')
              .setRequired(false),
          )
          .addStringOption((opt) =>
            opt
              .setName('location')
              .setDescription('Where it is — uses server default if omitted')
              .setRequired(false),
          )
          .addStringOption((opt) =>
            opt
              .setName('link')
              .setDescription('Optional URL (e.g. map link, event page)')
              .setRequired(false),
          )
          .addStringOption((opt) =>
            opt.setName('description').setDescription('Optional extra notes').setRequired(false),
          )
          .addBooleanOption((opt) =>
            opt
              .setName('facebook')
              .setDescription("Also post to the server's Facebook Page (default: server setting)")
              .setRequired(false),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName('edit')
          .setDescription('Update an existing game night without cancelling and recreating it')
          .addStringOption((opt) =>
            opt
              .setName('id')
              .setDescription('Game night ID (shown in the event embed footer)')
              .setRequired(true),
          )
          .addStringOption((opt) =>
            opt
              .setName('title')
              .setDescription('New event name')
              .setRequired(false),
          )
          .addStringOption((opt) =>
            opt
              .setName('date')
              .setDescription('New date (e.g. "August 22" or "aug 22")')
              .setRequired(false),
          )
          .addStringOption((opt) =>
            opt
              .setName('time')
              .setDescription('New start time (e.g. "7pm" or "7:00 PM")')
              .setRequired(false),
          )
          .addStringOption((opt) =>
            opt
              .setName('end_time')
              .setDescription('New end time (e.g. "10pm")')
              .setRequired(false),
          )
          .addStringOption((opt) =>
            opt.setName('location').setDescription('New location').setRequired(false),
          )
          .addStringOption((opt) =>
            opt.setName('link').setDescription('New URL (e.g. map link, event page)').setRequired(false),
          )
          .addStringOption((opt) =>
            opt.setName('description').setDescription('New extra notes').setRequired(false),
          )
          .addBooleanOption((opt) =>
            opt
              .setName('facebook')
              .setDescription('true = post to Facebook (or refresh the post), false = delete the Facebook post')
              .setRequired(false),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName('facebook-event')
          .setDescription('Get a pre-filled link to create a Facebook Event for a game night already posted there')
          .addStringOption((opt) =>
            opt
              .setName('id')
              .setDescription('Game night ID (shown in the event embed footer)')
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName('cancel')
          .setDescription('Cancel a game night')
          .addStringOption((opt) =>
            opt
              .setName('id')
              .setDescription('Game night ID (shown in the event embed footer)')
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub.setName('archive').setDescription('Archive channels for all past events'),
      )
      .addSubcommand((sub) =>
        sub
          .setName('privacy')
          .setDescription("Change one event's channel visibility, overriding the server default for it")
          .addStringOption((opt) =>
            opt
              .setName('id')
              .setDescription('Game night ID (shown in the event embed footer)')
              .setRequired(true),
          )
          .addBooleanOption((opt) =>
            opt
              .setName('open')
              .setDescription('true = open to everyone, false = RSVP only')
              .setRequired(true),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName('greeters')
          .setDescription("Set (or clear) this event's greeters — restricted to Light games, never seated together")
          .addStringOption((opt) =>
            opt
              .setName('id')
              .setDescription('Game night ID (shown in the event embed footer)')
              .setRequired(true),
          )
          .addUserOption((opt) =>
            opt.setName('greeter1').setDescription('First greeter').setRequired(false),
          )
          .addUserOption((opt) =>
            opt.setName('greeter2').setDescription('Second greeter (optional)').setRequired(false),
          )
          .addBooleanOption((opt) =>
            opt
              .setName('clear')
              .setDescription("Remove this event's greeters instead of setting them")
              .setRequired(false),
          )
          .addUserOption((opt) =>
            opt
              .setName('remove')
              .setDescription('Remove just this one greeter, leaving any other greeter in place')
              .setRequired(false),
          ),
      )
      .addSubcommand((sub) =>
        sub
          .setName('repost')
          .setDescription("Repost a pinned list as a fresh, up-to-date message at the bottom of this event's channel")
          .addStringOption((opt) =>
            opt
              .setName('item')
              .setDescription('Which message to repost')
              .setRequired(true)
              .addChoices(
                { name: 'Game lineup', value: 'game_list' },
                { name: 'Games to bring', value: 'requests' },
                { name: 'Snacks list', value: 'snacks' },
                { name: 'Quick Actions buttons', value: 'hub' },
                { name: 'All of the above', value: 'all' },
              ),
          ),
      ),
  )
  // ── game group ────────────────────────────────────────────────────────────────
  .addSubcommandGroup((group) =>
    group
      .setName('game')
      .setDescription('Game suggestion management')
      .addSubcommand((sub) =>
        sub
          .setName('cancel')
          .setDescription('Remove any game from the event lineup')
          .addStringOption((opt) =>
            opt.setName('title').setDescription('Exact game title to remove').setRequired(true),
          ),
      ),
  )
  // ── library group ─────────────────────────────────────────────────────────────
  .addSubcommandGroup((group) =>
    group
      .setName('library')
      .setDescription('Library management')
      .addSubcommand((sub) =>
        sub
          .setName('unrequest')
          .setDescription('View and remove any game request from an upcoming event'),
      ),
  )
  // ── challenge group ───────────────────────────────────────────────────────────
  .addSubcommandGroup((group) =>
    group
      .setName('challenge')
      .setDescription('Board game challenge scoring')
      .addSubcommand((sub) =>
        sub
          .setName('points')
          .setDescription("Add or subtract points from a user's board game challenge total")
          .addUserOption((opt) => opt.setName('user').setDescription('Who to adjust').setRequired(true))
          .addIntegerOption((opt) =>
            opt
              .setName('amount')
              .setDescription('Positive to add, negative to subtract (e.g. 50 or -50)')
              .setRequired(true),
          ),
      ),
  );

export async function handleEventRepost(interaction: ChatInputCommandInteraction): Promise<void> {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageEvents)) {
    await interaction.reply({ content: 'Only hosts and admins can repost event lists.', flags: MessageFlags.Ephemeral });
    return;
  }

  const gameNight = (await loadGameNights()).find(
    (gn) => gn.eventChannelId === interaction.channelId && !gn.cancelled && !gn.archived,
  );
  if (!gameNight) {
    await interaction.reply({
      content: 'Run this inside an active event channel.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const item = interaction.options.getString('item', true);
  const targets: RepostTarget[] = item === 'all' ? ALL_REPOST_TARGETS : [item as RepostTarget];

  const reposted: string[] = [];
  const skipped: string[] = [];
  for (const target of targets) {
    try {
      (await repostPin(interaction.client, gameNight, target) ? reposted : skipped).push(REPOST_TARGET_LABELS[target]);
    } catch (err) {
      console.error(`[repost] Failed to repost ${target} in channel ${interaction.channelId}:`, err);
      skipped.push(REPOST_TARGET_LABELS[target]);
    }
  }

  const lines: string[] = [];
  if (reposted.length > 0) lines.push(`✅ Reposted: ${reposted.join(', ')}.`);
  if (skipped.length > 0) {
    lines.push(`⏭️ Nothing to repost (or it failed — check the bot's logs): ${skipped.join(', ')}.`);
  }
  await interaction.editReply({ content: lines.join('\n') });
}

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  const group = interaction.options.getSubcommandGroup(true);
  const sub = interaction.options.getSubcommand();

  if (group === 'event') {
    if (sub === 'create') await handleEventCreate(interaction);
    else if (sub === 'edit') await handleEventEdit(interaction);
    else if (sub === 'cancel') await handleEventCancel(interaction);
    else if (sub === 'archive') await handleEventArchive(interaction);
    else if (sub === 'privacy') await handleEventPrivacy(interaction);
    else if (sub === 'greeters') await handleEventSetGreeters(interaction);
    else if (sub === 'repost') await handleEventRepost(interaction);
    else if (sub === 'facebook-event') await handleEventFacebookEvent(interaction);
  } else if (group === 'game') {
    if (sub === 'cancel') await handleHostGameCancel(interaction);
  } else if (group === 'library') {
    if (sub === 'unrequest') await handleLibraryUnrequest(interaction, true);
  } else if (group === 'challenge') {
    if (sub === 'points') await handleHostChallengePoints(interaction);
  }
}
