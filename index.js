// === Premium Ticket Bot (Discord.js v14) ===
const {
  Client,
  GatewayIntentBits,
  Partials,
  EmbedBuilder,
  ButtonBuilder,
  ActionRowBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
} = require("discord.js");
const fs = require("fs");
require("dotenv").config();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel],
});

// --- Persistent ticket counter ---
let ticketCounter = 0;
try {
  const data = fs.readFileSync("./tickets.json", "utf8");
  ticketCounter = JSON.parse(data).counter || 0;
} catch (_) {
  ticketCounter = 0;
}
const saveCounter = () =>
  fs.writeFileSync("./tickets.json", JSON.stringify({ counter: ticketCounter }, null, 2));

const {
  SERVER_ID,
  OWNER_ROLE_ID,
  HEADADMIN_ROLE_ID,
  BANNER_URL,
  TICKETS_CATEGORY_NAME,
  DEVELOPER_ID,
} = process.env;

// === Function: Update presence with open tickets ===
async function updatePresence(guild) {
  const category = guild.channels.cache.find(
    (c) => c.type === ChannelType.GuildCategory && c.name === TICKETS_CATEGORY_NAME
  );

  let openTickets = 0;
  if (category) {
    openTickets = category.children.cache.filter(
      (c) => c.type === ChannelType.GuildText
    ).size;
  }

  client.user.setPresence({
    status: "idle",
    activities: [{ name: `${openTickets} Tickets`, type: 3 }], // 👀 Watching X Tickets
  });
}

// === Ready ===
client.once("ready", () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  const guild = client.guilds.cache.get(SERVER_ID);
  if (guild) updatePresence(guild);
});

// === Developer Command: Setup Ticket Panel ===
client.on("messageCreate", async (message) => {
  if (message.author.bot) return;
  if (message.content !== "!setupTickets") return;

  if (message.author.id !== DEVELOPER_ID) {
    return message.reply("❌ Only the bot developer can run this command.");
  }

  const embed = new EmbedBuilder()
    .setTitle("🎟️ Support Tickets")
    .setDescription(
      "Need Help? Please Read Carefully\n\n" +
        "• Click the button that best matches the type of support you need.\n" +
        "• Provide a clear and detailed description of your issue.\n" +
        "• Missing or vague info may cause delays or timeouts.\n" +
        "• Repeated spam may lead to a timeout.\n\n" +
        "Thank you for helping us help you!"
    )
    .setImage(BANNER_URL)
    .setColor("Blurple");

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket_other")
      .setLabel("📄 Other")
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId("ticket_report")
      .setLabel("💬 Report a Player")
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId("ticket_bug")
      .setLabel("🐞 Bug Report")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId("ticket_promo")
      .setLabel("💲 Paid Promotion")
      .setStyle(ButtonStyle.Success)
  );

  await message.channel.send({ embeds: [embed], components: [row] });
});

// === Interaction Handler ===
client.on("interactionCreate", async (interaction) => {
  if (!interaction.isButton()) return;
  const guild = interaction.guild;

  // --- Create Ticket ---
  if (
    ["ticket_other", "ticket_report", "ticket_bug", "ticket_promo"].includes(
      interaction.customId
    )
  ) {
    ticketCounter++;
    saveCounter();

    // Find or create category
    let category = guild.channels.cache.find(
      (c) => c.type === ChannelType.GuildCategory && c.name === TICKETS_CATEGORY_NAME
    );
    if (!category) {
      category = await guild.channels.create({
        name: TICKETS_CATEGORY_NAME,
        type: ChannelType.GuildCategory,
      });
    }

    // Create ticket channel
    const channel = await guild.channels.create({
      name: `ticket-${ticketCounter}`,
      type: ChannelType.GuildText,
      parent: category.id,
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel],
        },
        {
          id: interaction.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
          ],
        },
        {
          id: OWNER_ROLE_ID,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
          ],
        },
        {
          id: HEADADMIN_ROLE_ID,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
          ],
        },
      ],
    });

    // Ticket embed
    const ticketEmbed = new EmbedBuilder()
      .setTitle("📩 Support Ticket")
      .setDescription(
        `Hello <@${interaction.user.id}>, our team will be with you shortly.\n\nClick **Close Ticket** when your issue is resolved.`
      )
      .setColor("Green");

    const closeButton = new ButtonBuilder()
      .setCustomId("closeTicket")
      .setLabel("🔒 Close Ticket")
      .setStyle(ButtonStyle.Danger);

    const row = new ActionRowBuilder().addComponents(closeButton);

    await interaction.reply({
      content: `✅ Ticket created: ${channel}`,
      ephemeral: true,
    });
    await channel.send({
      content: `<@${interaction.user.id}> <@&${OWNER_ROLE_ID}> <@&${HEADADMIN_ROLE_ID}>`,
      embeds: [ticketEmbed],
      components: [row],
    });

    updatePresence(guild);
  }

  // --- Close Ticket ---
  if (interaction.customId === "closeTicket") {
    const channel = interaction.channel;

    // Save transcript
    let messages = await channel.messages.fetch({ limit: 100 });
    messages = Array.from(messages.values()).reverse();
    const transcript = messages.map((m) => `${m.author.tag}: ${m.content}`).join("\n");

    fs.writeFileSync(`./transcript-${channel.name}.txt`, transcript);

    await interaction.reply({
      content: "🔒 Ticket will be closed in 5 seconds...",
      ephemeral: true,
    });

    setTimeout(async () => {
      await channel.delete();
      updatePresence(interaction.guild);
    }, 5000);
  }
});

client.login(process.env.TOKEN);

