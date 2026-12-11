window.SETS = [
/* ---------------- Set 1 ---------------- */
{
  type: "mc-texts", startAt: 1, textTitle: "Around town",
  items: [
    { kind: "notice", title: "CITY LIBRARY",
      text: "Please return books by the date on your receipt.\nLate returns: 20c per book per day.",
      options: ["You have to pay if you bring a book back late.", "You can keep books for 20 days.", "The library is closed for 20 days."], answer: 0,
      explain: "'Late returns: 20c per book per day' = you pay 20 cents for every day a book is late. '20' is a price, not a number of days." },
    { kind: "message", head: "From: Dan · To: Ellie",
      text: "Ellie – I'm at the café opposite the cinema, not the one next to it. I've got a table by the window. See you soon! Dan",
      options: ["Dan is waiting for Ellie outside the cinema.", "Dan wants Ellie to book a table.", "Dan wants to be sure Ellie goes to the right café."], answer: 2,
      explain: "'Opposite the cinema, not the one next to it' tells Ellie which café to go to. Dan is already inside at a table." },
    { kind: "notice", title: "SWIMMING POOL",
      text: "Children under 8 must be with an adult in the water at all times.",
      options: ["Children under 8 can't use the pool.", "An adult has to swim with young children.", "Adults can only swim at certain times."], answer: 1,
      explain: "Young children can swim, but an adult must be in the water with them." },
    { kind: "message", head: "To: All staff · Subject: Car park",
      text: "The car park will be closed on Thursday while the lines are repainted. Please use the car park on Hill Street instead. It will be free for staff that day.",
      options: ["Staff must pay to use the car park on Thursday.", "Staff can park on Hill Street on Thursday without paying.", "The Hill Street car park is closed on Thursday."], answer: 1,
      explain: "The usual car park is closed, so staff should use Hill Street, which is free for them on Thursday." },
    { kind: "notice", title: "BUS STOP",
      text: "Number 12 buses will not stop here from 3 to 17 May because of roadworks. Please use the stop outside the post office.",
      options: ["The number 12 bus is not running in May.", "The post office is closed because of roadworks.", "For two weeks, passengers should wait for the number 12 at a different stop."], answer: 2,
      explain: "The bus is still running, but for two weeks (3–17 May) it stops outside the post office instead." },
    { kind: "message", head: "Note from Mum",
      text: "Gran's coming for dinner tonight. Can you buy some bread on your way home? There's money on the kitchen table. Love, Mum",
      options: ["Mum wants someone to get bread later today.", "Gran is going to bring bread for dinner.", "Mum has left some bread on the table."], answer: 0,
      explain: "Mum asks her child to buy bread on the way home and has left money (not bread) on the table." }
  ]
},
/* ---------------- Set 2 ---------------- */
{
  type: "mc-texts", startAt: 1, textTitle: "School and work",
  items: [
    { kind: "notice", title: "SCIENCE LAB",
      text: "No food or drink in this room.\nBags must be left outside.",
      options: ["Students can eat in the lab if they are careful.", "Students must bring a drink to the lab.", "Students should leave their bags outside before they go in."], answer: 2,
      explain: "'Bags must be left outside' = put your bag outside before you enter. Food and drink are not allowed." },
    { kind: "message", head: "From: Carla · To: Tom",
      text: "Tom, the teacher says our project needs to be ready on Monday, not Friday! So we've got the weekend to finish it. Can we meet on Saturday? Carla",
      options: ["Carla wants to work on the project with Tom at the weekend.", "Carla and Tom have less time than they thought.", "The project has to be finished on Friday."], answer: 0,
      explain: "They now have until Monday (more time, not less), and Carla suggests meeting on Saturday to work on it." },
    { kind: "notice", title: "LANGUAGE SCHOOL",
      text: "Evening classes start again on 10 January.\nSign up at reception before 5 January.",
      options: ["The school is closed until 10 January.", "You need to put your name down before the classes start.", "Classes in January are in the morning."], answer: 1,
      explain: "'Sign up' = put your name on the list. You must do it before 5 January." },
    { kind: "message", head: "From: Ms Patel · To: Class 3B",
      text: "Remember that tomorrow's trip to the museum leaves at 8.30, not 9.00 as I said on Monday. Bring a packed lunch – the museum café will be closed.",
      options: ["The trip has changed from Monday to tomorrow.", "Students can buy lunch at the museum.", "The trip will start earlier than students were told."], answer: 2,
      explain: "On Monday she said 9.00, but the trip leaves at 8.30 – half an hour earlier. The café is closed, so students can't buy lunch there." },
    { kind: "notice", title: "OFFICE KITCHEN",
      text: "Please wash your cup and put it away.\nDon't leave dirty cups in the sink!",
      options: ["People should clean their own cups.", "The sink is broken.", "There are no cups in the kitchen."], answer: 0,
      explain: "Everyone should wash their own cup and not leave it dirty in the sink." },
    { kind: "message", head: "From: Jake · To: Mr Brown",
      text: "Hi Mr Brown, I'm sorry I can't come to football practice tonight. I've got a dentist's appointment at 5. I'll be there on Thursday. Jake",
      options: ["Jake has moved his dentist's appointment to Thursday.", "Jake will miss football practice because he has to see the dentist.", "Jake wants to know when the next practice is."], answer: 1,
      explain: "Jake can't go tonight because of the dentist. He will go to practice on Thursday." }
  ]
},
/* ---------------- Set 3 ---------------- */
{
  type: "mc-texts", startAt: 1, textTitle: "Travel and holidays",
  items: [
    { kind: "notice", title: "HAND LUGGAGE",
      text: "Maximum one bag per passenger.\nYour bag must fit under the seat in front of you.",
      options: ["Each passenger can take one small bag onto the plane.", "Passengers can take two small bags.", "All bags must go under the plane."], answer: 0,
      explain: "One bag per passenger, small enough to go under the seat in front – so it goes on the plane with you." },
    { kind: "message", head: "From: Lucy · To: Mark",
      text: "Our train's 40 minutes late, so we won't get to the hotel until 9. Can you tell reception? Lucy",
      options: ["Lucy has missed her train.", "Lucy wants Mark to meet her at the station.", "Lucy wants Mark to let the hotel know they'll arrive late."], answer: 2,
      explain: "'Can you tell reception?' = please tell the hotel. She's on the train, but it's late." },
    { kind: "notice", title: "CAMPSITE RULES",
      text: "Music must be turned off by 10 pm.\nThank you for thinking of other campers.",
      options: ["There is live music every night at 10.", "You can't play music late at night.", "The campsite closes at 10 pm."], answer: 1,
      explain: "After 10 pm, music must be off. The campsite doesn't close." },
    { kind: "message", head: "From: Sunshine Hotel · To: Mr Lopez",
      text: "Thank you for your booking. Breakfast is included in the price and is served from 7 to 10. Check-in is from 2 pm.",
      options: ["Mr Lopez can't go to his room before 2 pm.", "Mr Lopez must pay extra for breakfast.", "Breakfast finishes at 7."], answer: 0,
      explain: "Check-in is from 2 pm, so that's the earliest he can get his room. Breakfast is included (no extra cost) and finishes at 10." },
    { kind: "notice", title: "BOAT TRIPS",
      text: "Tickets sold on board only.\nCash, please.",
      options: ["You need to buy your ticket before you get on the boat.", "Boat trip tickets are only sold online.", "You can't pay by card for boat trips."], answer: 2,
      explain: "'Cash, please' = pay with money, not a card. You buy the ticket on the boat ('on board')." },
    { kind: "message", head: "From: Grandma · To: Sam",
      text: "Sam, thanks for the postcard from Italy! It arrived today. Grandpa wants to know if you've tried real Italian ice cream yet. Love, Grandma",
      options: ["Grandma is going to send Sam a postcard.", "Grandma has received something from Sam.", "Grandpa has bought Sam some ice cream."], answer: 1,
      explain: "Sam sent a postcard and it arrived today. Grandpa only asks about the ice cream." }
  ]
},
/* ---------------- Set 4 ---------------- */
{
  type: "mc-texts", startAt: 1, textTitle: "At home and with friends",
  items: [
    { kind: "notice", title: "TO ALL RESIDENTS",
      text: "The lift will not be working on Tuesday morning.\nWe are sorry for any problems this causes.",
      options: ["People will have to use the stairs on Tuesday morning.", "The lift is broken until Tuesday.", "Residents should report problems with the lift."], answer: 0,
      explain: "The lift won't work on Tuesday morning, so people will need the stairs then." },
    { kind: "message", head: "From: Ana · To: Maya",
      text: "Maya, I've found your earrings! You left them in my bathroom. I'll bring them to school tomorrow. Ana",
      options: ["Ana wants to borrow Maya's earrings.", "Ana has lost her earrings at school.", "Maya left her earrings at Ana's house."], answer: 2,
      explain: "'You left them in my bathroom' = Maya didn't take them home from Ana's house." },
    { kind: "message", head: "Note on the fridge",
      text: "This cake is for Dad's birthday tomorrow – please DON'T eat it! There are biscuits in the cupboard.",
      options: ["Dad has made a cake.", "You can have biscuits but not the cake.", "The cake is for a party today."], answer: 1,
      explain: "The cake is for tomorrow, so don't eat it – but you can eat the biscuits." },
    { kind: "message", head: "From: Leo · To: Sam",
      text: "Sam, the party's still on, but it's at my cousin's flat now, not my house. I'll text you the address. Leo",
      options: ["The party will be at a different place.", "The party has been cancelled.", "Sam needs to send Leo an address."], answer: 0,
      explain: "'Still on' = it's still happening. Only the place has changed; Leo will send the address." },
    { kind: "notice", title: "FOR SALE",
      text: "Children's bike, 2 years old, good condition.\n€40 or best offer.\nCall Pete: 07700 900123",
      options: ["The bike is free.", "The bike needs repairing.", "The seller might accept less than €40."], answer: 2,
      explain: "'Or best offer' = Pete will think about a lower price. The bike is in good condition." },
    { kind: "message", head: "From: Sophie · To: Kim",
      text: "Kim, I'm sorry I couldn't come to your concert. Mum says you were brilliant! Can you send me a video? Sophie",
      options: ["Sophie went to Kim's concert with her mum.", "Sophie would like to see Kim's performance.", "Sophie wants Kim to film her."], answer: 1,
      explain: "Sophie missed the concert and wants a video of Kim playing. Her mum went." }
  ]
},
/* ---------------- Set 5 ---------------- */
{
  type: "mc-texts", startAt: 1, textTitle: "Shops and services",
  items: [
    { kind: "notice", title: "SALE",
      text: "All shoes half price\nthis weekend only!",
      options: ["You can get two pairs of shoes for the price of one.", "Shoes will cost 50% less on Saturday and Sunday.", "The shop is closed this weekend."], answer: 1,
      explain: "Half price = 50% less, and only this weekend." },
    { kind: "notice", title: "PHARMACY",
      text: "Open 8 am – 8 pm Monday to Saturday\nSundays 10 am – 2 pm",
      options: ["The pharmacy is not open on Sundays.", "On Saturdays the pharmacy opens at 10.", "The pharmacy closes earlier on Sundays."], answer: 2,
      explain: "On Sundays it closes at 2 pm; on other days it closes at 8 pm." },
    { kind: "message", head: "From: City Dental Clinic",
      text: "Reminder: your appointment is on Wednesday 12 March at 3.15 pm. If you can't come, please call us at least 24 hours before.",
      options: ["You should phone if you need to cancel.", "You must call the clinic to say you are coming.", "The clinic is closed on Wednesday."], answer: 0,
      explain: "You only need to call if you can't come – at least a day before." },
    { kind: "notice", title: "WASHING INSTRUCTIONS",
      text: "Wash at 30°C.\nDo not dry in direct sunlight.",
      options: ["This item must be washed by hand.", "Don't leave this item in the sun to dry.", "Wash this item in very hot water."], answer: 1,
      explain: "'Do not dry in direct sunlight' = don't dry it in the sun. 30°C is not very hot." },
    { kind: "message", head: "From: Mike's Bikes · To: Ms Grant",
      text: "Hi Ms Grant, your bike is ready. We fixed the brakes and the back light. You can collect it any time after 2 pm today.",
      options: ["The bike's front light is broken.", "Ms Grant can pick up her bike this afternoon.", "The shop needs to keep the bike until tomorrow."], answer: 1,
      explain: "'You can collect it any time after 2 pm today' = she can pick it up this afternoon." },
    { kind: "notice", title: "CAFÉ",
      text: "Free Wi-Fi for customers.\nAsk at the counter for the password.",
      options: ["Customers can get the password from a member of staff.", "You need to pay to use the Wi-Fi.", "The password is written on the counter."], answer: 0,
      explain: "'Ask at the counter' = ask the person who works there." }
  ]
},
/* ---------------- Set 6 ---------------- */
{
 "type": "mc-texts",
 "startAt": 1,
 "textTitle": "Health and sport",
 "items": [
  {
   "kind": "notice",
   "title": "SPORTS CENTRE",
   "text": "Gym members: please book your place in the exercise classes online.\nNo booking = no class!",
   "options": [
    "You must book exercise classes before you go.",
    "You can only become a member online.",
    "Exercise classes are free for gym members."
   ],
   "answer": 0,
   "explain": "'Please book your place… No booking = no class' = you need a booking to join a class."
  },
  {
   "kind": "message",
   "head": "From: Dr Patel's surgery · To: Joe Burns",
   "text": "Your appointment on Monday at 10.15 is now at 11.45 on the same day, as Dr Patel has a meeting. Call us if this time is not OK.",
   "options": [
    "Joe's appointment is on a different day now.",
    "Joe needs to call to make a new appointment.",
    "Joe's appointment is later than before."
   ],
   "answer": 2,
   "explain": "Same day (Monday), but 11.45 instead of 10.15. Joe only calls if the new time is a problem."
  },
  {
   "kind": "notice",
   "title": "TENNIS COURTS",
   "text": "Courts 3 and 4 closed for repairs until the end of May.\nCourts 1 and 2 open as usual.",
   "options": [
    "You can't play tennis here until the end of May.",
    "Only two of the courts are open at the moment.",
    "The courts are open later in May."
   ],
   "answer": 1,
   "explain": "Courts 3 and 4 are closed; courts 1 and 2 are open, so you can still play on two courts."
  },
  {
   "kind": "message",
   "head": "Sam → Lily",
   "text": "Lily, I've hurt my foot so I can't run with you on Saturday. But I can still come to the park and watch! Can you get me a coffee on the way?",
   "options": [
    "Sam wants to meet Lily at the park.",
    "Sam wants Lily to run more slowly.",
    "Sam wants to change the day of their run."
   ],
   "answer": 0,
   "explain": "Sam can't run, but he will come to the park to watch, so they will still meet there."
  },
  {
   "kind": "notice",
   "title": "SWIMMING LESSONS",
   "text": "Beginners' class: Tuesdays 6–7 pm.\nBring your own towel. Goggles can be borrowed from reception.",
   "options": [
    "You have to bring goggles to the class.",
    "You can get goggles at the pool.",
    "The pool gives you a towel."
   ],
   "answer": 1,
   "explain": "'Goggles can be borrowed from reception' = the pool lends them to you. You bring your own towel."
  },
  {
   "kind": "message",
   "head": "To: Running club members · Subject: Sunday",
   "text": "This week's run starts at the lake, not the car park. We meet at 8 am as usual. Don't forget water – it's going to be hot!",
   "options": [
    "The run is earlier than usual this week.",
    "Members should bring a drink.",
    "Members should park at the lake."
   ],
   "answer": 1,
   "explain": "'Don't forget water' = bring something to drink. The time (8 am) is the usual time."
  }
 ]
},
/* ---------------- Set 7 ---------------- */
{
 "type": "mc-texts",
 "startAt": 1,
 "textTitle": "Food and eating out",
 "items": [
  {
   "kind": "notice",
   "title": "PIZZA ROMA",
   "text": "Order before 6 pm and get a free drink with every pizza.\nTakeaway only.",
   "options": [
    "You can eat your pizza in the restaurant after 6 pm.",
    "You get something free if you order early.",
    "Drinks are free all day."
   ],
   "answer": 1,
   "explain": "A free drink comes with every pizza ordered before 6 pm. 'Takeaway only' = you can't eat there."
  },
  {
   "kind": "message",
   "head": "Mum → Leo",
   "text": "Leo, there's soup in the fridge for your lunch. Heat it for 3 minutes. I'll be back at 4 and we'll go shopping for your party.",
   "options": [
    "Leo's mum wants him to make lunch for her.",
    "Leo needs to go shopping before 4.",
    "Leo's mum has left him something to eat."
   ],
   "answer": 2,
   "explain": "'There's soup in the fridge for your lunch' = his mum has left food for him. They go shopping together later."
  },
  {
   "kind": "notice",
   "title": "SCHOOL CANTEEN",
   "text": "Hot meals are served from 12.00 until 1.30.\nSandwiches are available all day.",
   "options": [
    "You can get a hot meal at any time.",
    "You can only buy sandwiches at lunchtime.",
    "You can buy sandwiches in the afternoon."
   ],
   "answer": 2,
   "explain": "Sandwiches are sold 'all day', so also in the afternoon. Hot meals are only from 12 to 1.30."
  },
  {
   "kind": "message",
   "head": "From: The Green Kitchen · To: Anna Silva",
   "text": "Thank you for booking a table for six on Friday at 8 pm. If you need to cancel, please tell us by Thursday.",
   "options": [
    "Anna has booked a table for Thursday.",
    "Anna must say by Thursday if she can't come.",
    "Anna must pay for the table on Thursday."
   ],
   "answer": 1,
   "explain": "'If you need to cancel, please tell us by Thursday.' The table is for Friday."
  },
  {
   "kind": "notice",
   "title": "CAFÉ",
   "text": "Free water for all customers.\nPlease ask at the counter.",
   "options": [
    "You can't buy water in this café.",
    "Customers can get water without paying.",
    "Water is only for people who buy food."
   ],
   "answer": 1,
   "explain": "'Free water for all customers' = customers don't pay for water. They ask for it at the counter."
  },
  {
   "kind": "message",
   "head": "Rosa → Mike",
   "text": "Mike, I'm making dinner tonight but I've got no eggs. Can you get some on your way home? We've got plenty of milk, so don't buy any.",
   "options": [
    "Rosa wants Mike to buy milk and eggs.",
    "Rosa wants Mike to cook dinner tonight.",
    "Rosa needs eggs for the dinner."
   ],
   "answer": 2,
   "explain": "'I've got no eggs. Can you get some?' She says they have plenty of milk, so Mike shouldn't buy any."
  }
 ]
},
/* ---------------- Set 8 ---------------- */
{
 "type": "mc-texts",
 "startAt": 1,
 "textTitle": "Free time",
 "items": [
  {
   "kind": "notice",
   "title": "CINEMA",
   "text": "Tuesday is Family Day.\nChildren's tickets half price when they come with an adult.",
   "options": [
    "Children can watch films free on Tuesdays.",
    "Tickets for children cost less on Tuesdays.",
    "Adults can't come on Tuesdays."
   ],
   "answer": 1,
   "explain": "Half price = 50% of the usual price, for children with an adult on Tuesdays."
  },
  {
   "kind": "message",
   "head": "Kim → Josh",
   "text": "Josh, the concert starts at 8, not 7.30 like I said. Let's meet at 7.30 outside the hall and get something to drink first.",
   "options": [
    "Kim wants to meet before the concert starts.",
    "Kim has changed the time they meet.",
    "Kim can't go to the concert now."
   ],
   "answer": 0,
   "explain": "They meet at 7.30 and the concert starts at 8, so they meet before it begins."
  },
  {
   "kind": "notice",
   "title": "ART CLASS",
   "text": "Saturday mornings, 10–12.\nAll materials included in the price.\nMax. 10 people.",
   "options": [
    "You need to bring paints and paper.",
    "The class is for ten weeks.",
    "Only a small group can join."
   ],
   "answer": 2,
   "explain": "'Max. 10 people' = ten people or fewer can come. Materials are included, so you don't bring them."
  },
  {
   "kind": "message",
   "head": "From: City Museum · To: All members",
   "text": "Our new dinosaur exhibition opens on 3 March. Members can visit for free during the first week. Normal price: £8.",
   "options": [
    "The exhibition is free for everyone in March.",
    "Members don't pay to see the exhibition in its first week.",
    "Members pay £8 for the exhibition."
   ],
   "answer": 1,
   "explain": "'Members can visit for free during the first week' of the exhibition."
  },
  {
   "kind": "notice",
   "title": "PARK",
   "text": "No ball games on the grass near the lake.\nUse the sports field.",
   "options": [
    "You can't play football anywhere in the park.",
    "You can play ball games in a different part of the park.",
    "The sports field is near the lake."
   ],
   "answer": 1,
   "explain": "Ball games aren't allowed near the lake, but you can play on the sports field."
  },
  {
   "kind": "message",
   "head": "Grandad → Ella",
   "text": "Ella, the book you wanted is in the library now. I've asked them to keep it for you until Friday. Grandad",
   "options": [
    "Ella can get the book before Friday.",
    "Ella's grandad has bought the book for her.",
    "The library will be closed on Friday."
   ],
   "answer": 0,
   "explain": "The library will keep the book for Ella until Friday, so she should get it by then."
  }
 ]
},
/* ---------------- Set 9 ---------------- */
{
 "type": "mc-texts",
 "startAt": 1,
 "textTitle": "Messages from friends",
 "items": [
  {
   "kind": "message",
   "head": "Ollie → Ben",
   "text": "Ben, can I borrow your blue jacket for my interview tomorrow? Mine is too small now. I'll give it back on Friday.",
   "options": [
    "Ollie wants to buy a jacket like Ben's.",
    "Ollie needs Ben's jacket for one day.",
    "Ollie is giving Ben a jacket."
   ],
   "answer": 1,
   "explain": "He wants to borrow it for tomorrow's interview and give it back on Friday."
  },
  {
   "kind": "message",
   "head": "Zara → Priya",
   "text": "Priya, my train is late so I'll miss the start of the film. Go in without me and I'll find you inside.",
   "options": [
    "Zara wants Priya to wait for her outside.",
    "Zara can't come to the film now.",
    "Zara wants Priya to go into the cinema."
   ],
   "answer": 2,
   "explain": "'Go in without me and I'll find you inside.'"
  },
  {
   "kind": "message",
   "head": "Tom → Class 3B group",
   "text": "Hi all! Mr Lee says we can finish our project next week, not on Monday. So no meeting this weekend!",
   "options": [
    "The project has to be ready on Monday.",
    "The students will meet this weekend.",
    "The students have more time for the project."
   ],
   "answer": 2,
   "explain": "The project can be finished next week instead of Monday, so they have more time and don't need to meet."
  },
  {
   "kind": "message",
   "head": "Nina → Dad",
   "text": "Dad, I've left my keys at home. I'll be back at 6. Will you be in? If not, I'll wait at Grandma's.",
   "options": [
    "Nina wants her dad to bring her keys to school.",
    "Nina wants to know if her dad will be at home.",
    "Nina is going to stay at Grandma's tonight."
   ],
   "answer": 1,
   "explain": "'Will you be in?' = will you be at home? She can't open the door without her keys."
  },
  {
   "kind": "message",
   "head": "Jack → Emma",
   "text": "Emma, thanks for the photos from the party! Can you send me the one of me and Max too? It's my favourite.",
   "options": [
    "Jack wants another photo from Emma.",
    "Jack wants Emma to take a photo of him.",
    "Jack is sending Emma a photo."
   ],
   "answer": 0,
   "explain": "He thanks her for the photos and asks for one more: the one of him and Max."
  },
  {
   "kind": "message",
   "head": "Maria → Sofia",
   "text": "Sofia, I can't come to your house tonight – I've got a cold. Can we do our homework together tomorrow at school instead?",
   "options": [
    "Maria is too ill to go to school tomorrow.",
    "Maria wants to change their plan.",
    "Maria has finished her homework."
   ],
   "answer": 1,
   "explain": "She can't come tonight and suggests doing the homework tomorrow at school instead."
  }
 ]
},
/* ---------------- Set 10 ---------------- */
{
 "type": "mc-texts",
 "startAt": 1,
 "textTitle": "Travel and transport",
 "items": [
  {
   "kind": "notice",
   "title": "BUS STOP",
   "text": "Number 12 does not stop here on Sundays.\nPlease use the stop in Market Square.",
   "options": [
    "The number 12 bus doesn't run on Sundays.",
    "This bus stop is closed every day.",
    "On Sundays you get the number 12 in a different place."
   ],
   "answer": 2,
   "explain": "The bus still runs on Sundays, but it stops in Market Square instead."
  },
  {
   "kind": "message",
   "head": "From: Sun Air · To: Paul Grant",
   "text": "Your flight to Madrid tomorrow is on time. Online check-in is now open. Remember: one small bag only in the cabin.",
   "options": [
    "Paul can check in on the internet now.",
    "Paul's flight is late.",
    "Paul can take two bags in the cabin."
   ],
   "answer": 0,
   "explain": "'Online check-in is now open.' The flight is on time and one small bag only is allowed."
  },
  {
   "kind": "notice",
   "title": "TRAIN STATION",
   "text": "Tickets bought on the train cost more.\nPlease buy your ticket before you travel.",
   "options": [
    "You can't buy tickets on the train.",
    "It's cheaper to buy your ticket at the station.",
    "Tickets are cheaper on the train."
   ],
   "answer": 1,
   "explain": "Tickets bought on the train cost more, so buying before you travel is cheaper."
  },
  {
   "kind": "message",
   "head": "Lucy → Mark",
   "text": "Mark, my car isn't working so I'll come by bike. I might be 10 minutes late. Start the meeting without me!",
   "options": [
    "Lucy can't come to the meeting.",
    "Lucy may arrive after the start.",
    "Lucy is going to take the bus."
   ],
   "answer": 1,
   "explain": "'I might be 10 minutes late. Start the meeting without me!' She is still coming."
  },
  {
   "kind": "notice",
   "title": "CAR PARK",
   "text": "Pay at the machine before you return to your car.\nThe machine takes cards only.",
   "options": [
    "You can't pay with coins.",
    "You pay when you drive out of the car park.",
    "Parking is free with a card."
   ],
   "answer": 0,
   "explain": "'The machine takes cards only' = you can't use coins or notes."
  },
  {
   "kind": "message",
   "head": "From: Lakeside Hotel · To: Mr Ito",
   "text": "Thank you for your booking. You can arrive from 3 pm. If you come earlier, you can leave your bags at reception.",
   "options": [
    "Mr Ito can go to his room before 3 pm.",
    "Mr Ito must arrive at 3 pm.",
    "Mr Ito can leave his bags at the hotel if he arrives early."
   ],
   "answer": 2,
   "explain": "Rooms are ready from 3 pm, but guests who come earlier can leave their bags at reception."
  }
 ]
}
];
