import { WorkerEntrypoint } from "cloudflare:workers";
import type { DiscordGateway } from "./discord-gateway";
import type { Back } from "../src/lib/gateway-relay";

/**
 * Lets the account's Nova AI Worker keep its own bot connected to Discord. An always-on connection
 * keeps a Durable Object in memory around the clock, and the Free plan has room for one such object
 * per account: DiscordGateway. So the relay's sockets live in that object, and share nothing else
 * with it.
 *
 * Only Workers with a service binding to this class can call it. It has no public address, and that
 * binding gives them no access to anything else here.
 */
export class GatewayRelay extends WorkerEntrypoint<{
  DISCORD_GATEWAY: DurableObjectNamespace<DiscordGateway>;
}> {
  async open(discord: string, back: Back): Promise<void> {
    await this.env.DISCORD_GATEWAY.getByName("main").relay(discord, back);
  }
}
