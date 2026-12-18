export function cachedQuote(
  row:{printingId:string;finish:"regular"|"foil"|"etched";language:string;proxy:boolean},
  selected:string,card:Record<string,unknown>|undefined
):null|{source:string;minor:number;currency:"USD";reference:string;finish:string;language:string};
