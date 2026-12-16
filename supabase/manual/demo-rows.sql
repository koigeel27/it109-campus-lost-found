-- Optional demo data. Replace OWNER_UUID with your user id (Authentication > Users).
insert into items.items (owner_id, title, type, category, location, description, status) values
 ('OWNER_UUID', 'Blue water bottle', 'lost',  'Bottle',  'Library, 2nd floor', 'Steel bottle with a sticker.', 'verified'),
 ('OWNER_UUID', 'Black umbrella',    'found', 'Umbrella','Main gate',          'Left at the guard post.',      'verified'),
 ('OWNER_UUID', 'Student ID card',   'found', 'ID card', 'Cafeteria',          'Name is covered.',             'pending');
