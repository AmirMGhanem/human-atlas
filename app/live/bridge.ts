/** Where the game (store.ts) hands over the answers of a live round; client.ts sends them on. Its own file so that the store
 *  doesn't depend on the network code. */
export const answers:{send:(m:{t:'tap';p:number}|{t:'pick';id:string}|{t:'pass'})=>void}={send:()=>{}};
