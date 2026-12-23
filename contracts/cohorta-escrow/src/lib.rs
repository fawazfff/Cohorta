#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, contractevent, token, panic_with_error, Address, Env, Vec,
};

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum EscrowError {
    AlreadyInitialized = 1,
    InvalidConfiguration = 2,
    AlreadySettled = 3,
    DepositWindowClosed = 4,
    GroupFull = 5,
    AlreadyDeposited = 6,
    NotAuthorized = 7,
    SettlementTooEarly = 8,
    UnknownParticipant = 9,
    DuplicateWinner = 10,
    NotRegistered = 11,
    MinimumNotMet = 12,
}

#[contracttype]
#[derive(Clone)]
pub struct EscrowConfig {
    pub admin: Address,
    pub token: Address,
    pub deposit_amount: i128,
    pub deadline: u64,
    pub review_period_secs: u64,
    pub min_participants: u32,
    pub max_participants: u32,
    pub settled: bool,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Config,
    Participants,
    Deposited(Address),
    RegisteredMembers,
    Winners,
    Refunded,
}

#[contractevent]
pub struct EscrowDeposited {
    #[topic]
    pub participant: Address,
}

#[contractevent]
pub struct EscrowRefunded {
    #[topic]
    pub admin: Address,
    pub participants: u32,
}

#[contractevent]
pub struct EscrowSettled {
    #[topic]
    pub admin: Address,
    pub winners: u32,
}

#[contractevent]
pub struct EscrowCancelled {
    #[topic]
    pub admin: Address,
    pub participants: u32,
}

#[contractevent]
pub struct EscrowEmergencyRefunded {
    #[topic]
    pub caller: Address,
    pub participants: u32,
}

#[contractevent]
pub struct EscrowMembersRegistered {
    pub count: u32,
}

#[contract]
pub struct CohortaEscrow;

#[contractimpl]
impl CohortaEscrow {
    /// The admin is the authorised off-chain verifier. The token must be the
    /// Stellar Asset Contract for the configured Testnet USDC asset.
    pub fn __constructor(
        env: Env,
        admin: Address,
        token_address: Address,
        deposit_amount: i128,
        deadline: u64,
        review_period_secs: u64,
        min_participants: u32,
        max_participants: u32,
    ) {
        // The deployer must explicitly authorize the wallet stored as admin.
        admin.require_auth();
        let now = env.ledger().timestamp();
        if deposit_amount <= 0
            || min_participants < 2
            || max_participants < min_participants
            || max_participants > 20
            || review_period_secs == 0
            || review_period_secs > 7_u64 * 24 * 60 * 60
            || deadline <= now
            || deadline > now.saturating_add(90_u64 * 24 * 60 * 60)
        {
            panic_with_error!(&env, EscrowError::InvalidConfiguration);
        }
        // Keep every possible pool multiplication inside i128.
        if deposit_amount > i128::MAX / (max_participants as i128) {
            panic_with_error!(&env, EscrowError::InvalidConfiguration);
        }

        let config = EscrowConfig {
            admin: admin.clone(),
            token: token_address,
            deposit_amount,
            deadline,
            review_period_secs,
            min_participants,
            max_participants,
            settled: false,
        };
        env.storage().instance().set(&DataKey::Config, &config);
        env.storage()
            .instance()
            .set(&DataKey::Participants, &Vec::<Address>::new(&env));
        env.storage().instance().set(&DataKey::Winners, &Vec::<Address>::new(&env));
        env.storage().instance().set(&DataKey::Refunded, &false);
        let mut registered = Vec::new(&env);
        registered.push_back(admin);
        env.storage().instance().set(&DataKey::RegisteredMembers, &registered);
        Self::extend_instance_ttl(&env);
    }

    /// The organiser registers joined wallets before they can deposit.
    /// Re-registering an existing wallet is safe and does not consume another slot.
    pub fn register_members(
        env: Env,
        admin: Address,
        members: Vec<Address>,
    ) -> Result<u32, EscrowError> {
        admin.require_auth();
        Self::extend_instance_ttl(&env);
        let config = Self::config(&env)?;
        if admin != config.admin {
            return Err(EscrowError::NotAuthorized);
        }
        if config.settled {
            return Err(EscrowError::AlreadySettled);
        }
        if env.ledger().timestamp() >= config.deadline {
            return Err(EscrowError::DepositWindowClosed);
        }

        let mut registered: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::RegisteredMembers)
            .unwrap_or(Vec::new(&env));
        let mut added = 0_u32;
        for member in members.iter() {
            if !registered.contains(&member) {
                if registered.len() >= config.max_participants {
                    return Err(EscrowError::GroupFull);
                }
                registered.push_back(member);
                added += 1;
            }
        }
        env.storage().instance().set(&DataKey::RegisteredMembers, &registered);
        Self::extend_instance_ttl(&env);
        EscrowMembersRegistered { count: added }.publish(&env);
        Ok(added)
    }

    pub fn registered_count(env: Env) -> u32 {
        let registered: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::RegisteredMembers)
            .unwrap_or(Vec::new(&env));
        registered.len()
    }

    pub fn is_registered(env: Env, participant: Address) -> bool {
        let registered: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::RegisteredMembers)
            .unwrap_or(Vec::new(&env));
        registered.contains(&participant)
    }

    /// A participant authorises an exact USDC deposit into this escrow.
    pub fn deposit(env: Env, participant: Address) -> Result<(), EscrowError> {
        participant.require_auth();
        Self::extend_instance_ttl(&env);
        let config = Self::config(&env)?;
        if config.settled {
            return Err(EscrowError::AlreadySettled);
        }
        if env.ledger().timestamp() >= config.deadline {
            return Err(EscrowError::DepositWindowClosed);
        }
        let registered: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::RegisteredMembers)
            .unwrap_or(Vec::new(&env));
        if !registered.contains(&participant) {
            return Err(EscrowError::NotRegistered);
        }
        if registered.len() < config.min_participants {
            return Err(EscrowError::MinimumNotMet);
        }

        let key = DataKey::Deposited(participant.clone());
        if env.storage().persistent().has(&key) {
            return Err(EscrowError::AlreadyDeposited);
        }

        let mut participants: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::Participants)
            .unwrap_or(Vec::new(&env));
        if participants.len() >= config.max_participants {
            return Err(EscrowError::GroupFull);
        }

        let escrow_address = env.current_contract_address();
        let token_client = token::Client::new(&env, &config.token);
        token_client.transfer(&participant, &escrow_address, &config.deposit_amount);

        participants.push_back(participant.clone());
        env.storage()
            .persistent()
            .set(&key, &true);
        env.storage()
            .instance()
            .set(&DataKey::Participants, &participants);
        Self::extend_persistent_ttl(&env, &key);

        // Keep the config live after the deposit window and review period.
        env.storage().instance().set(&DataKey::Config, &config);
        Self::extend_instance_ttl(&env);
        EscrowDeposited { participant }.publish(&env);
        Ok(())
    }

    /// The authorised verifier submits the final list of successful members.
    /// The contract checks membership, prevents duplicate winners and
    /// distributes forfeited deposits evenly. Integer remainder goes to the
    /// first winner. If nobody succeeds, or the minimum group size was not
    /// reached, every participant receives a full refund.
    pub fn settle(
        env: Env,
        admin: Address,
        successful: Vec<Address>,
    ) -> Result<u32, EscrowError> {
        admin.require_auth();
        Self::extend_instance_ttl(&env);
        let mut config = Self::config(&env)?;
        if admin != config.admin {
            return Err(EscrowError::NotAuthorized);
        }
        if config.settled {
            return Err(EscrowError::AlreadySettled);
        }

        let settlement_time = config.deadline.saturating_add(config.review_period_secs);
        if env.ledger().timestamp() < settlement_time {
            return Err(EscrowError::SettlementTooEarly);
        }

        let participants: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::Participants)
            .unwrap_or(Vec::new(&env));

        if participants.len() < config.min_participants || successful.is_empty() {
            Self::refund_all(&env, &config, &participants);
            env.storage().instance().set(&DataKey::Winners, &Vec::<Address>::new(&env));
            env.storage().instance().set(&DataKey::Refunded, &true);
            config.settled = true;
            env.storage().instance().set(&DataKey::Config, &config);
            EscrowRefunded { admin: admin.clone(), participants: participants.len() }.publish(&env);
            return Ok(0);
        }

        let mut checked_winners: Vec<Address> = Vec::new(&env);
        for winner in successful.iter() {
            if !participants.contains(&winner) {
                return Err(EscrowError::UnknownParticipant);
            }
            if checked_winners.contains(&winner) {
                return Err(EscrowError::DuplicateWinner);
            }
            checked_winners.push_back(winner);
        }

        let participant_count = participants.len() as i128;
        let winner_count = successful.len() as i128;
        let forfeited_total = (participant_count - winner_count) * config.deposit_amount;
        let reward_per_winner = forfeited_total / winner_count;
        let remainder = forfeited_total % winner_count;

        let escrow_address = env.current_contract_address();
        let token_client = token::Client::new(&env, &config.token);
        let mut first_winner = true;
        for winner in successful.iter() {
            let extra = if first_winner { remainder } else { 0 };
            first_winner = false;
            let payout = config.deposit_amount + reward_per_winner + extra;
            token_client.transfer(&escrow_address, &winner, &payout);
        }

        env.storage().instance().set(&DataKey::Winners, &successful);
        env.storage().instance().set(&DataKey::Refunded, &false);
        config.settled = true;
        env.storage().instance().set(&DataKey::Config, &config);
        EscrowSettled { admin: admin.clone(), winners: successful.len() }.publish(&env);
        Ok(successful.len())
    }

    /// The admin can cancel before the deadline. All deposited funds are
    /// returned; this function cannot be called after the deadline.
    pub fn cancel(env: Env, admin: Address) -> Result<(), EscrowError> {
        admin.require_auth();
        Self::extend_instance_ttl(&env);
        let mut config = Self::config(&env)?;
        if admin != config.admin {
            return Err(EscrowError::NotAuthorized);
        }
        if config.settled {
            return Err(EscrowError::AlreadySettled);
        }
        if env.ledger().timestamp() >= config.deadline {
            return Err(EscrowError::DepositWindowClosed);
        }

        let participants: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::Participants)
            .unwrap_or(Vec::new(&env));
        Self::refund_all(&env, &config, &participants);
        env.storage().instance().set(&DataKey::Winners, &Vec::<Address>::new(&env));
        env.storage().instance().set(&DataKey::Refunded, &true);
        config.settled = true;
        env.storage().instance().set(&DataKey::Config, &config);
        EscrowCancelled { admin: admin.clone(), participants: participants.len() }.publish(&env);
        Ok(())
    }

    /// Anyone can trigger a full refund if the organiser never settles.
    /// The seven-day grace period starts after the agreed review period ends.
    pub fn emergency_refund(env: Env, caller: Address) -> Result<u32, EscrowError> {
        caller.require_auth();
        Self::extend_instance_ttl(&env);
        let mut config = Self::config(&env)?;
        if config.settled {
            return Err(EscrowError::AlreadySettled);
        }
        let refund_time = config
            .deadline
            .saturating_add(config.review_period_secs)
            .saturating_add(7_u64 * 24 * 60 * 60);
        if env.ledger().timestamp() < refund_time {
            return Err(EscrowError::SettlementTooEarly);
        }

        let participants: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::Participants)
            .unwrap_or(Vec::new(&env));
        Self::refund_all(&env, &config, &participants);
        env.storage().instance().set(&DataKey::Winners, &Vec::<Address>::new(&env));
        env.storage().instance().set(&DataKey::Refunded, &true);
        config.settled = true;
        env.storage().instance().set(&DataKey::Config, &config);
        EscrowEmergencyRefunded { caller: caller.clone(), participants: participants.len() }.publish(&env);
        Ok(participants.len())
    }

    pub fn is_deposited(env: Env, participant: Address) -> bool {
        env.storage().persistent().has(&DataKey::Deposited(participant))
    }

    pub fn config_summary(
        env: Env,
    ) -> (Address, Address, i128, u64, u64, u32, u32, bool) {
        let config = Self::config(&env).unwrap();
        (
            config.admin,
            config.token,
            config.deposit_amount,
            config.deadline,
            config.review_period_secs,
            config.min_participants,
            config.max_participants,
            config.settled,
        )
    }

    pub fn settlement_summary(env: Env) -> (bool, Vec<Address>) {
        let refunded = env
            .storage()
            .instance()
            .get(&DataKey::Refunded)
            .unwrap_or(false);
        let winners = env
            .storage()
            .instance()
            .get(&DataKey::Winners)
            .unwrap_or(Vec::new(&env));
        (refunded, winners)
    }

    pub fn summary(env: Env) -> (u32, u32, bool, u64) {
        let config = Self::config(&env).unwrap();
        let participants: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::Participants)
            .unwrap_or(Vec::new(&env));
        (
            participants.len(),
            config.min_participants,
            config.settled,
            config.deadline,
        )
    }

    fn extend_instance_ttl(env: &Env) {
        let max_ttl = env.storage().max_ttl();
        env.storage().instance().extend_ttl(max_ttl / 2, max_ttl);
    }

    fn extend_persistent_ttl(env: &Env, key: &DataKey) {
        let max_ttl = env.storage().max_ttl();
        env.storage().persistent().extend_ttl(key, max_ttl / 2, max_ttl);
    }

    fn config(env: &Env) -> Result<EscrowConfig, EscrowError> {
        env.storage()
            .instance()
            .get(&DataKey::Config)
            .ok_or(EscrowError::InvalidConfiguration)
    }

    fn refund_all(env: &Env, config: &EscrowConfig, participants: &Vec<Address>) {
        let token_client = token::Client::new(env, &config.token);
        let escrow_address = env.current_contract_address();
        for participant in participants.iter() {
            token_client.transfer(&escrow_address, &participant, &config.deposit_amount);
        }
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{
        testutils::{Address as _, Ledger},
        token::StellarAssetClient,
    };

    fn setup(
        min_participants: u32,
        max_participants: u32,
    ) -> (Env, Address, Address, Address, Address, Address, Address) {
        let env = Env::default();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let alice = Address::generate(&env);
        let bob = Address::generate(&env);
        let carol = Address::generate(&env);
        let token_address = env.register_stellar_asset_contract_v2(admin.clone()).address();
        let token = StellarAssetClient::new(&env, &token_address);
        token.mint(&alice, &1_000);
        token.mint(&bob, &1_000);
        token.mint(&carol, &1_000);

        let contract_id = env.register(
            CohortaEscrow,
            (
                &admin,
                &token_address,
                &100_i128,
                &10_u64,
                &10_u64,
                &min_participants,
                &max_participants,
            ),
        );
        let client = CohortaEscrowClient::new(&env, &contract_id);
        client.register_members(
            &admin,
            &soroban_sdk::vec![&env, alice.clone(), bob.clone(), carol.clone()],
        );
        (env, admin, alice, bob, carol, token_address, contract_id)
    }

    #[test]
    fn deposits_open_only_after_minimum_members_are_registered() {
        let env = Env::default();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let alice = Address::generate(&env);
        let bob = Address::generate(&env);
        let token_address = env.register_stellar_asset_contract_v2(admin.clone()).address();
        let token = StellarAssetClient::new(&env, &token_address);
        token.mint(&alice, &1_000);
        token.mint(&bob, &1_000);
        let contract_id = env.register(
            CohortaEscrow,
            (&admin, &token_address, &100_i128, &10_u64, &10_u64, &3_u32, &5_u32),
        );
        let client = CohortaEscrowClient::new(&env, &contract_id);
        client.register_members(&admin, &soroban_sdk::vec![&env, alice.clone()]);
        assert_eq!(client.registered_count(), 2);
        assert!(matches!(client.try_deposit(&alice), Err(Ok(EscrowError::MinimumNotMet))));

        client.register_members(&admin, &soroban_sdk::vec![&env, bob.clone()]);
        assert_eq!(client.registered_count(), 3);
        client.deposit(&alice);
        assert_eq!(token.balance(&alice), 900);
    }

    #[test]
    fn winners_recover_deposit_and_split_forfeiture() {
        let (env, admin, alice, bob, carol, token_address, contract_id) = setup(2, 5);
        let client = CohortaEscrowClient::new(&env, &contract_id);
        client.deposit(&alice);
        client.deposit(&bob);
        client.deposit(&carol);

        env.ledger().with_mut(|ledger| ledger.timestamp = 20);
        client.settle(&admin, &soroban_sdk::vec![&env, alice.clone(), bob.clone()]);

        let token = StellarAssetClient::new(&env, &token_address);
        assert_eq!(token.balance(&alice), 1_050);
        assert_eq!(token.balance(&bob), 1_050);
        assert_eq!(token.balance(&carol), 900);
        assert_eq!(client.summary(), (3, 2, true, 10));
    }

    #[test]
    fn settlement_is_rejected_before_review_period_ends() {
        let (env, admin, alice, bob, _carol, _token_address, contract_id) = setup(2, 5);
        let client = CohortaEscrowClient::new(&env, &contract_id);
        client.deposit(&alice);
        client.deposit(&bob);

        assert!(matches!(
            client.try_settle(&admin, &soroban_sdk::vec![&env, alice.clone()]),
            Err(Ok(EscrowError::SettlementTooEarly))
        ));
    }

    #[test]
    fn duplicate_winners_are_rejected_without_moving_funds() {
        let (env, admin, alice, bob, _carol, token_address, contract_id) = setup(2, 5);
        let client = CohortaEscrowClient::new(&env, &contract_id);
        client.deposit(&alice);
        client.deposit(&bob);

        env.ledger().set_timestamp(20);
        assert!(matches!(
            client.try_settle(&admin, &soroban_sdk::vec![&env, alice.clone(), alice.clone()]),
            Err(Ok(EscrowError::DuplicateWinner))
        ));

        let token = StellarAssetClient::new(&env, &token_address);
        assert_eq!(token.balance(&alice), 900);
        assert_eq!(token.balance(&bob), 900);
        assert_eq!(client.summary(), (2, 2, false, 10));
    }

    #[test]
    fn unknown_winners_are_rejected_without_moving_funds() {
        let (env, admin, alice, bob, _carol, token_address, contract_id) = setup(2, 5);
        let client = CohortaEscrowClient::new(&env, &contract_id);
        client.deposit(&alice);
        client.deposit(&bob);
        let outsider = Address::generate(&env);

        env.ledger().set_timestamp(20);
        assert!(matches!(
            client.try_settle(&admin, &soroban_sdk::vec![&env, alice.clone(), outsider]),
            Err(Ok(EscrowError::UnknownParticipant))
        ));

        let token = StellarAssetClient::new(&env, &token_address);
        assert_eq!(token.balance(&alice), 900);
        assert_eq!(token.balance(&bob), 900);
        assert_eq!(client.summary(), (2, 2, false, 10));
    }

    #[test]
    fn unregistered_wallet_cannot_deposit() {
        let (env, admin, _alice, _bob, _carol, token_address, contract_id) = setup(2, 5);
        let client = CohortaEscrowClient::new(&env, &contract_id);
        let outsider = Address::generate(&env);
        let token = StellarAssetClient::new(&env, &token_address);
        token.mint(&outsider, &1_000);

        let attempt = client.try_deposit(&outsider);
        assert!(matches!(attempt, Err(Ok(EscrowError::NotRegistered))));

        client.register_members(&admin, &soroban_sdk::vec![&env, outsider.clone()]);
        client.deposit(&outsider);
        assert_eq!(token.balance(&outsider), 900);
    }

    #[test]
    fn underfilled_group_gets_refunded() {
        let (env, admin, alice, _bob, _carol, token_address, contract_id) = setup(2, 5);
        let client = CohortaEscrowClient::new(&env, &contract_id);
        client.deposit(&alice);
        env.ledger().with_mut(|ledger| ledger.timestamp = 20);
        client.settle(&admin, &soroban_sdk::vec![&env]);

        let token = StellarAssetClient::new(&env, &token_address);
        assert_eq!(token.balance(&alice), 1_000);
        assert_eq!(client.summary(), (1, 2, true, 10));
    }
    #[test]
    fn organiser_cancellation_refunds_all_deposits() {
        let (env, admin, alice, bob, _carol, token_address, contract_id) = setup(2, 5);
        let client = CohortaEscrowClient::new(&env, &contract_id);
        client.deposit(&alice);
        client.deposit(&bob);

        client.cancel(&admin);

        let token = StellarAssetClient::new(&env, &token_address);
        assert_eq!(token.balance(&alice), 1_000);
        assert_eq!(token.balance(&bob), 1_000);
        assert_eq!(client.summary(), (2, 2, true, 10));
        assert!(matches!(
            client.try_deposit(&alice),
            Err(Ok(EscrowError::AlreadySettled))
        ));
    }

    #[test]
    fn emergency_refund_is_permissionless_after_review_and_grace_period() {
        let (env, _admin, alice, bob, caller, token_address, contract_id) = setup(2, 5);
        let client = CohortaEscrowClient::new(&env, &contract_id);
        client.deposit(&alice);
        client.deposit(&bob);

        env.ledger().set_timestamp(10 + 10 + 7 * 24 * 60 * 60 - 1);
        assert!(matches!(
            client.try_emergency_refund(&caller),
            Err(Ok(EscrowError::SettlementTooEarly))
        ));

        env.ledger().set_timestamp(10 + 10 + 7 * 24 * 60 * 60);
        assert_eq!(client.emergency_refund(&caller), 2);

        let token = StellarAssetClient::new(&env, &token_address);
        assert_eq!(token.balance(&alice), 1_000);
        assert_eq!(token.balance(&bob), 1_000);
        assert_eq!(client.summary(), (2, 2, true, 10));
        assert!(matches!(
            client.try_deposit(&alice),
            Err(Ok(EscrowError::AlreadySettled))
        ));
    }

}
