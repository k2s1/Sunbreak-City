import { DESTINATIONS, location } from './island.js'
import { PLAYER } from './crowd.js'
import { OFFICER } from './police.js'

const profiles = [
  {
    name:'Maya',age:26,job:'Surf instructor',place:'Riptide Pier',
    question:'You’ve been watching those waves. Ever tried surfing?',
    yes:'Then you know the best bit. For a few seconds the noise of the whole city just drops away.',
    no:'My first lesson lasted three seconds. I fell in before the board even moved. We all start somewhere!',
    story:'I used to work nights at the hotel. Now I teach surfing at sunrise. Same view, much better hours.',
    tip:'Riptide Pier. Stand under the big wheel just before sunset and the whole sea turns pink.',
    flirt:'I was trying to play it cool. Then you smiled. I like you too, Kai.'
  },
  {
    name:'Nia',age:28,job:'DJ',place:'Downtown',
    question:'I’m putting a sunset set together. Do you dance?',
    yes:'Good. I need someone who’ll stay on the floor when I sneak a little disco into a house set.',
    no:'I never did either. Then my sister dragged me out for one song. We stayed until sunrise.',
    story:'The shaker on my last track is a jar of seashells. I recorded it right here, with the waves underneath.',
    tip:'Downtown, after dark. Drive slowly between the towers and watch the lights slide over your hood.',
    flirt:'I think we’ve got chemistry. And for once, I’m not talking about the music.'
  },
  {
    name:'Sofia',age:25,job:'Photographer',place:'Mirage Park',
    question:'I’m chasing good light today. Do you like having your picture taken?',
    yes:'A natural! Stand with the sun behind you and the palms make a perfect frame.',
    no:'Same here. That’s why I’m usually on the other side of the lens.',
    story:'I photograph the same corner of the promenade every morning. No two days look alike.',
    tip:'Mirage Park has these long strips of shadow between the trees. It’s my favorite spot for portraits.',
    flirt:'I keep looking at you instead of the light. I think that says it all.'
  },
  {
    name:'Skye',age:29,job:'Sailing coach',place:'North Point',
    question:'The wind’s picking up. Are you a fan of going fast?',
    yes:'Me too. There’s a second when the boat lifts and the spray hits your face. I live for that.',
    no:'Then I’d take you out at dawn. No wake, no crowds, just us and a very sleepy harbor.',
    story:'My dad taught me to tie sailing knots with my shoelaces. He forgot to teach me how to undo them.',
    tip:'North Point has a great run of ramps inland from the coast. Go while the road’s dry.',
    flirt:'I was hoping you’d flirt with me. Took you long enough!'
  },
  {
    name:'June',age:25,job:'Barista',place:'Ocean Drive',
    question:'I’m off the clock at Cafe Sol. Coffee person?',
    yes:'Try a shot of espresso over coconut ice. That’s how we survive the afternoon rush.',
    no:'Then it’s lime and mint for you. The trick is a pinch of salt.',
    story:'I keep a notebook of sketches people leave on napkins. One regular draws me a tiny sailboat every Friday.',
    tip:'My spot is Cafe Sol on Ocean Drive. Look for the turquoise walls across from the beach.',
    flirt:'I like you, Kai. I’d even share my last cinnamon roll with you.'
  },
  {
    name:'Alba',age:30,job:'Architect',place:'Laguna Pools',
    question:'I’m sketching the hotels along the shore. Do you like the old pastel ones?',
    yes:'Me too. Curved balconies, striped awnings, all those sherbet colors. They make this city feel like summer.',
    no:'More of a skyline person? I love the glass towers at dusk. They look like slices of sky.',
    story:'I built my first hotel out of wet sand. Oddly enough, I’m still drawing plans on the beach.',
    tip:'Laguna Pools, north of here. All that blue against the hotel walls. Don’t forget to get out of the car before you swim.',
    flirt:'I have a soft spot for that smile. I’d like to stay a little longer.'
  },
  {
    name:'Elena',age:27,job:'Volleyball coach',place:'Crash Course',
    question:'I’ve got a break before practice. Are you competitive?',
    yes:'Good answer. I once played through a downpour to settle a tie. We still argue about who won.',
    no:'Honestly, the best part of practice is diving into the sea afterwards.',
    story:'I promised my team I’d learn to serve left-handed this year. So far the only thing I’ve hit is an umbrella.',
    tip:'Try the Crash Course. Start straight and keep accelerating toward the first ramp. It’s a long way down!',
    flirt:'Not fair, Kai. I was about to say exactly the same thing to you.'
  },
  {
    name:'Rosa',age:31,job:'Florist',place:'Sunset Beach',
    question:'I just finished a wedding on the sand. Would you have a party on the beach?',
    yes:'String lights in the palms, a long table by the water, bare feet. Count me in.',
    no:'Fair. One gust of wind and we spent the whole afternoon fetching place cards from the sea.',
    story:'My flower stall started with a bicycle and two buckets. I still make my morning deliveries on that bike.',
    tip:'Sunset Beach, on the south coast. I go for the quiet, especially when the city starts lighting up.',
    flirt:'You’ve made me blush. I’m glad it’s not just me feeling this.'
  },
  {
    name:'Isla',age:26,job:'Travel writer',place:'Riptide Pier',
    question:'I’m writing about the island. First time in Sunbreak?',
    yes:'Take the coast road north and keep the sea on your right. That’s how I fell for this place.',
    no:'Then you know the problem. Every time I pick a favorite district, I find another one.',
    story:'I came here to write a weekend guide. Six months later, I still haven’t booked a ticket home.',
    tip:'Riptide Pier. On a clear day you can see the sails all the way past the lighthouse.',
    flirt:'I might leave this part out of my travel diary. I’d rather keep it between us.'
  },
  null,
  {
    name:'Theo',age:32,job:'Chef',place:'Ocean Drive',
    question:'I’m testing a menu for the waterfront. Do you like spicy food?',
    yes:'Perfect. Grilled pineapple, chili, and a squeeze of lime. You’ll want seconds.',
    no:'Try the coconut rice. The little crunch on top is toasted cashew.',
    story:'My first kitchen was a cart with one burner. Some nights I miss how simple that was.',
    tip:'Head for Ocean Drive. The prettiest cafe fronts are just across the road from the beach.',
    flirt:'You’re charming, Kai. I’d like to see where this goes.'
  },
  {
    name:'Finn',age:27,job:'Bike mechanic',place:'Southport Yard',
    question:'I’m taking a long lunch. Do you get around by bike?',
    yes:'Good call. A bike fits between the palms, and you never need to find parking.',
    no:'Try the Cruiser sometime. It’s got a very respectable little bell.',
    story:'My first bike was three different colors. Built it out of parts my neighbors were going to throw out.',
    tip:'Southport Yard is my favorite place to practice jumps. You can take a bike over the ramps too.',
    flirt:'I’m glad you said something. I’ve been trying to think of a good line since you got here.'
  },
  {
    age:34,job:'Sunbreak Police',place:'Riptide Pier',duty:true,
    question:'We’re out on foot patrol today. Is everything all right?',
    yes:'Good to hear. Enjoy your day, and look both ways before you cross.',
    no:'Sorry to hear that. We walk this street all day, so come and find us if you need a hand.',
    story:'I grew up six blocks from the beach. Now I patrol the streets I used to skateboard on.',
    tip:'Riptide Pier around sunset. Half the calls I get there are about lost sunglasses.'
  },
  {
    age:41,job:'Sunbreak Police',place:'Mirage Park',duty:true,
    question:'Good to see people out and about. Are you finding your way around?',
    yes:'Then you know the city. Keep your speed down and we’ll only ever meet like this.',
    no:'Press M for the map. And if you’re really lost, remember that the sea is always east.',
    story:'Nineteen years in uniform, and I’ve helped more ducks across the road than I’ve made arrests.',
    tip:'Mirage Park, early in the morning. It’s the only place in town where nobody honks.'
  },
  {
    age:29,job:'Sunbreak Police',place:'North Point',duty:true,
    question:'We’ve had some fast cars through here today. Did you see any?',
    yes:'Thanks, that helps. If they want to race, the ramps at North Point are made for it.',
    no:'No problem. You’d have heard them long before you saw them.',
    story:'I came to the police straight from the lifeguard tower. The boots took some getting used to.',
    tip:'North Point. Long straights, big ramps and nobody around to complain about the noise.'
  },
  {
    age:47,job:'Sunbreak Police',place:'Ocean Drive',duty:true,
    question:'Staying out of trouble?',
    yes:'That’s what I like to hear. It keeps my shift nice and short.',
    no:'I appreciate the honesty. Let’s pretend I didn’t ask.',
    story:'They offered me a desk once. No window, no palm trees. I was back on the street by lunch.',
    tip:'Ocean Drive. It has the best coffee on the coast, and I’ve tested all of it.'
  }
]
// Officers keep it professional, whoever asks.
const onDuty = {
  flirt:'That’s kind, but I’m on duty. Is there something I can help you with?',
  ask:'That’s a no. I’m on duty. Is there something else I can help you with?',
  friends:'No problem. Is there anything else I can do for you?',
  dance:'Not in uniform. My partner would never let me forget it.',
  walk:'I have to stay on my beat. You’ll be fine on your own.',
  law:'Quiet so far. If you hear one of us shout, stop where you are and it all goes a lot easier.',
  ride:'If you want to jump ramps, do it at the Crash Course and not in traffic. Press M to find it.',
  music:'Whatever the beach bars are playing. It carries a long way at night.',
  thanks:'Any time. Take care out there.'
}
const badges = ['Vega','Brooks','Hale','Reed','Moreno','Quinn','Ortiz','Lane','Marsh','Doyle','Ellis','Grant']
const guests = ['Alex','Drew','River','Ali','Remy','Reese','Charlie','Cleo','Jordan','Jules','Ari','Parker','Robin','Alexis','Noa','Blair']

export function nameOf(person) {
  if (person.style===PLAYER) return 'Kai'
  if (person.style>=OFFICER) return 'Officer '+badges[person.serial%badges.length]
  return person.resident ? profiles[person.style].name : guests[person.serial%guests.length]
}

export function intent(message) {
  const s=message.toLowerCase().replace(/[’']/g,'').trim()
  if (/\b(bye|goodbye|see you|gotta go|cya)\b/.test(s)) return 'bye'
  if (/\b(just friends|lets be friends|no,? thanks|not interested|stop|not now|leave me alone)\b/.test(s) ||
      /\b(no|not|never|dont|wont|cant)\b.*\b(kiss(ing)?|flirt(ing)?|date|dance|walk|like you|love you)\b/.test(s)) return 'friends'
  if (/\b(kiss(ing)?|smooch|make out)\b/.test(s)) return 'ask'
  if (/\b(dance|dancing|boogie)\b/.test(s)) return 'dance'
  if (/\b(walk together|walk with me|take a walk|lets walk|follow me|come with me)\b/.test(s)) return 'walk'
  if (/\b(mark it|pin it|waypoint|show me on the map)\b/.test(s)) return 'pin'
  if (/\b(flirt|crush|cute|gorgeous|beautiful|attractive|pretty|handsome|charming|hot|date|lovely|smile|like you|love you)\b/.test(s)) return 'flirt'
  if (/\b(police|cops?|arrest(ed)?|crimes?|wanted|trouble|jail|sirens?)\b/.test(s)) return 'law'
  if (/\b(hobby|hobbies|story|about you(rself)?|do for (work|a living)|job|work|what do you do|passion|interests?)\b/.test(s)) return 'story'
  if (/\b(who are you|name|how old|age)\b/.test(s)) return 'name'
  if (/\b(weather|rain|sunny|night|time|sunset)\b/.test(s)) return 'weather'
  if (/\b(where are we|this place|this street)\b/.test(s)) return 'here'
  if (/\b(visit|spot|place|where|recommend|city|town|island|tip|tips|map|food|coffee|eat)\b/.test(s)) return 'spot'
  if (/\b(ramp|jump|race|car|ride|drive|driving|bike|speed)\b/.test(s)) return 'ride'
  if (/\b(surf|waves|beach|swim|sea|ocean|water|pool)\b/.test(s)) return 'sea'
  if (/\b(music|song|band|dj|listen)\b/.test(s)) return 'music'
  if (/\b(thank|thanks|cool|wow|nice|awesome|great)\b/.test(s)) return 'thanks'
  if (/\b(no|nope|nah|not|never|dont|havent|cant)\b/.test(s)) return 'no'
  if (/\b(yep|yeah|yes|sure|yup|absolutely|i have|i do|love it)\b/.test(s)) return 'yes'
  if (/\b(hi|hey|hello|hola|yo|sup|how are you|hows it going|whats up)\b/.test(s)) return 'hello'
  return 'other'
}

const choices = {
  yes:'Yes!',no:'Not really',story:'Tell me about you',spot:'Favorite spot?',pin:'Mark it on my map',
  music:'Into music?',sea:'Best beach?',ride:'Any driving tips?',weather:'How’s the weather?',law:'Quiet day?'
}

export class Conversation {
  constructor(person,memory) {
    this.profile = profiles[person.style]
    this.name = nameOf(person)
    this.memory = memory
    const {question,duty} = this.profile
    this.topic = memory.met ? 'return' : 'intro'
    this.greeting = duty ? memory.met ? `Hello again, Kai. ${memory.talked?'What can I do for you?':question}` : `Hello, I’m ${this.name}. ${question}` :
      memory.kissed ? `Hey, Kai. I’m still smiling about that kiss. Got time to stay a while?` :
      memory.met ? `Kai! Good to see you again. ${memory.talked?'What’s on your mind?':question}` :
      `Hey, I’m ${this.name}. ${question}`
    memory.met = true
    this.offered = false
    this.suggestions = memory.talked ? [duty ? 'law' : 'story','spot'] : ['yes','no']
  }
  get choices() {
    return this.suggestions.map(id=>[id,choices[id]])
  }
  reply(topic,game) {
    const bio=this.profile, memory=this.memory
    if (this.offered) {
      this.offered=false
      this.suggestions=['spot','music']
      if (topic==='confirm') return {action:'kiss'}
      memory.mutual=false
      return {line:'No worries, Kai. We can just hang out.'}
    }
    const respond = (line, ...suggestions)=>{
      this.suggestions = suggestions.length ? suggestions : [bio.duty && topic!=='law' ? 'law' : 'story','spot']
      this.topic=topic
      return {line}
    }
    if (bio.duty && onDuty[topic]) {
      memory.talked=true
      return respond(onDuty[topic])
    }
    if (topic==='friends') {
      memory.mutual=false
      memory.kissed=false
      return respond('Of course. Friends it is. What would you like to talk about?')
    }
    if (topic==='ask') {
      if (!memory.talked) return respond(`Let’s talk a bit first. ${bio.question}`,'yes','no')
      if (!memory.mutual) return respond('Let’s not rush. Tell me how you feel about me first.')
      this.offered=true
      return respond('I’d like to kiss you too. Would you like that now?')
    }
    if (topic==='flirt') {
      if (!memory.talked) return respond(`You’re sweet. Let’s talk a little first. ${bio.question}`,'yes','no')
      memory.mutual=true
      return respond(bio.flirt,'spot','music')
    }
    if (topic==='other') {
      return respond(this.topic==='other' ? 'You lost me a little. Try asking about my job, the weather or places to go.' :
        `I’m not sure I caught that. ${bio.question}`,'yes','no')
    }
    if (topic==='bye') return {action:'leave'}
    const first = !memory.talked || this.suggestions[0]==='yes'
    memory.talked=true
    switch (topic) {
      case 'dance': return {action:'dance',line:'Absolutely! Follow my lead.'}
      case 'walk': return {action:'walk'}
      case 'yes': case 'no': return respond(first ? bio[topic] : topic==='yes' ? 'I like the way you think.' : 'Fair enough. Let’s change the subject.')
      case 'story': return respond(bio.story,'spot','music')
      case 'name': return respond(bio.duty ? `${this.name}, ${bio.job}. These streets are my beat.` : `I’m ${this.name}, ${bio.age}. My day job? ${bio.job}.`)
      case 'spot': return respond(bio.tip,'pin','story')
      case 'pin':
        game.waypoint=DESTINATIONS.find(d=>d.name===bio.place)
        return respond(`I marked ${bio.place} on your map. Follow the arrow when you head out.`,'ride','sea')
      case 'here': {
        const [street,area]=location(game.player.x,game.player.z)
        return respond(`We’re on ${street}, in ${area}. Want to know where I like to go?`,'spot','ride')
      }
      case 'weather': {
        const hour=Math.floor(game.hour), night=hour>=19 || hour<6
        return respond(game.rain>.36 ? 'Heavy showers. Watch the corners out there, the road gets slippery.' :
          night ? 'It’s a clear night. The city lights are my favorite part.' :
          hour>=17 ? 'Sunset’s starting. You picked a good time to stop.' : 'Plenty of sun today. A perfect excuse to get in the water.','sea','spot')
      }
      case 'ride': return respond('Try the Crash Course. Point straight down the lane and hit the first ramp at speed. Press M to find it.','spot','sea')
      case 'sea': return respond('I like the quiet stretch at Sunset Beach. For a swim without waves, try Laguna Pools.','spot','weather')
      case 'law': return respond('Officers walk the main streets in pairs. Cause trouble near them and they’ll come after you on foot.','spot','ride')
      case 'music': return respond('I like a warm bass line and a little percussion. Want to try a dance together?','story','spot')
      case 'thanks': return respond('Any time, Kai. It’s nice having company.','music','ride')
      default: return respond(`${bio.duty ? 'Hello, Kai.' : 'Hey, Kai! I’m doing well.'} ${bio.question}`,'yes','no')
    }
  }
}
