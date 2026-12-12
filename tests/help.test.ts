import { describe, it, expect, vi } from 'vitest';
import { PermissionFlagsBits } from 'discord.js';
import { execute } from '../src/commands/help';

function makeInteraction(permissions: Set<bigint>) {
  return {
    memberPermissions: { has: (perm: bigint) => permissions.has(perm) },
    reply: vi.fn(async () => {}),
    followUp: vi.fn(async () => {}),
  } as any;
}

// Every message /help sends (the reply, plus any follow-ups), as embed JSON.
function sentMessages(interaction: ReturnType<typeof makeInteraction>): any[][] {
  return [...interaction.reply.mock.calls, ...interaction.followUp.mock.calls].map(([payload]: any[]) =>
    payload.embeds.map((e: any) => e.toJSON()),
  );
}

// Discord's per-message cap: the combined length of every title, description,
// field name/value, footer, and author name across all embeds in one message.
function embedTextLength(embeds: any[]): number {
  return embeds.reduce(
    (sum, e) =>
      sum +
      (e.title?.length ?? 0) +
      (e.description?.length ?? 0) +
      (e.footer?.text?.length ?? 0) +
      (e.author?.name?.length ?? 0) +
      (e.fields ?? []).reduce((s: number, f: any) => s + f.name.length + f.value.length, 0),
    0,
  );
}

describe('/help', () => {
  it('replies successfully for a regular member (no admin/host fields)', async () => {
    const interaction = makeInteraction(new Set());
    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalled();
    const embed = interaction.reply.mock.calls[0][0].embeds[0].toJSON();
    expect(embed.fields.some((f: any) => f.name.includes('/admin'))).toBe(false);
    expect(embed.fields.some((f: any) => f.name.includes('/host'))).toBe(false);
  });

  it('points new members to /getting-started', async () => {
    const interaction = makeInteraction(new Set());
    await execute(interaction);

    const embed = interaction.reply.mock.calls[0][0].embeds[0].toJSON();
    expect(embed.description).toContain('/getting-started');
  });

  it('replies successfully for a host', async () => {
    const interaction = makeInteraction(new Set([PermissionFlagsBits.ManageEvents]));
    await execute(interaction);

    const embed = interaction.reply.mock.calls[0][0].embeds[0].toJSON();
    expect(embed.fields.some((f: any) => f.name.includes('/host'))).toBe(true);
    expect(embed.fields.some((f: any) => f.name.includes('/admin'))).toBe(false);
  });

  it('replies successfully for an admin, with the admin fields in an ephemeral follow-up', async () => {
    const interaction = makeInteraction(new Set([PermissionFlagsBits.ManageGuild]));
    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalled();
    const embed = interaction.reply.mock.calls[0][0].embeds[0].toJSON();
    expect(embed.fields.some((f: any) => f.name.includes('/host'))).toBe(true);
    expect(embed.fields.some((f: any) => f.name.includes('/admin'))).toBe(false);

    expect(interaction.followUp).toHaveBeenCalledTimes(1);
    const followUp = interaction.followUp.mock.calls[0][0];
    expect(followUp.flags).toBe(interaction.reply.mock.calls[0][0].flags);
    const adminEmbed = followUp.embeds[0].toJSON();
    expect(adminEmbed.fields.length).toBeGreaterThan(0);
    expect(adminEmbed.fields.every((f: any) => f.name.includes('/admin'))).toBe(true);
  });

  it('sends no follow-up for members or hosts', async () => {
    for (const permissions of [new Set<bigint>(), new Set([PermissionFlagsBits.ManageEvents])]) {
      const interaction = makeInteraction(permissions);
      await execute(interaction);
      expect(interaction.followUp).not.toHaveBeenCalled();
    }
  });

  // Regression test: the admin /help reply grew past Discord's 6000-character
  // per-message embed limit, so Discord rejected it and /help silently failed
  // for admins. Every message sent must stay under the cap.
  it('keeps every message within Discord\'s 6000-character total embed limit', async () => {
    const tiers = [
      new Set<bigint>(),
      new Set([PermissionFlagsBits.ManageEvents]),
      new Set([PermissionFlagsBits.ManageGuild]),
    ];
    for (const permissions of tiers) {
      const interaction = makeInteraction(permissions);
      await execute(interaction);
      for (const embeds of sentMessages(interaction)) {
        expect(embedTextLength(embeds)).toBeLessThanOrEqual(6000);
      }
    }
  });

  // Regression test: an /admin field previously grew past Discord's 1024-char
  // field value limit, which made EmbedBuilder throw and silently broke
  // /help for every admin (no reply, no error visible to the user).
  it('keeps every embed field within Discord limits regardless of permission tier', async () => {
    const tiers = [
      new Set<bigint>(),
      new Set([PermissionFlagsBits.ManageEvents]),
      new Set([PermissionFlagsBits.ManageGuild]),
    ];
    for (const permissions of tiers) {
      const interaction = makeInteraction(permissions);
      await expect(execute(interaction)).resolves.not.toThrow();

      for (const embed of sentMessages(interaction).flat()) {
        expect(embed.fields.length).toBeLessThanOrEqual(25);
        for (const field of embed.fields) {
          expect(field.name.length).toBeLessThanOrEqual(256);
          expect(field.value.length).toBeLessThanOrEqual(1024);
        }
      }
    }
  });
});
